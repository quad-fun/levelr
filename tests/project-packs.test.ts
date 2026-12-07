import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isProjectPurchase, projectCheckoutParameters } from '../src/lib/billing/checkout';
import { paidProjectPacks } from '../src/lib/billing/project-packs';
import { validProjectPrice, reserveAvailableExtraction, reserveAllowance } from '../src/lib/billing/policy';
import type { Counter, CounterStore } from '../src/lib/ai/quota-core';

const session = { id:'cs_pack', created:1000, customer:'cus_owner', client_reference_id:'user_owner', mode:'payment', status:'complete', payment_status:'paid', payment_intent:'pi_pack', metadata:{app:'levelr',plan:'project',clerk_user_id:'user_owner',price_id:'price_project'} };
const item = { price:{id:'price_project'}, quantity:1, amount_subtotal:14900, currency:'usd' };
const charge = { id:'ch_pack', status:'succeeded', paid:true, captured:true, refunded:false, amount_refunded:0, disputed:false, customer:'cus_owner', currency:'usd' };
const payment = { status:'succeeded', customer:'cus_owner', currency:'usd', amount_received:14900, latest_charge:charge };
function stripeFixture(sessions: object[] = [session], line: object = item, intent: object = payment) {
  return {checkout:{sessions:{list:({customer}:{customer:string})=>{assert.equal(customer,'cus_owner');return(async function*(){for(const value of sessions)yield value;})();},listLineItems:async()=>({data:[line],has_more:false})}},paymentIntents:{retrieve:async(id:string,params:object)=>{assert.equal(id,'pi_pack');assert.deepEqual(params,{expand:['latest_charge']});return intent;}}} as unknown as Parameters<typeof paidProjectPacks>[0];
}
function counterFixture() {
  const data = new Map<string,{value:Counter;version:string}>();let version=0;
  const store:CounterStore={read:async key=>{const row=data.get(key);return row?{value:{...row.value},version:row.version}:null;},write:async(key,value,previous)=>{if((data.get(key)?.version??null)!==previous)return false;data.set(key,{value:{...value},version:String(++version)});return true;}};
  return {store,data};
}
test('Project Pack requires the configured $149 one-time 20-credit price, never Starter or Team',()=>{
  const price={active:true,currency:'usd',unit_amount:14900,type:'one_time',recurring:null,metadata:{app:'levelr',plan:'project',included_extractions:'20'}};
  assert.equal(validProjectPrice(price),true);
  for(const patch of [{unit_amount:1900},{unit_amount:39900},{currency:'eur'},{active:false},{type:'recurring'},{recurring:{interval:'month',interval_count:1,usage_type:'licensed'}},{metadata:{...price.metadata,included_extractions:'100'}},{metadata:{...price.metadata,plan:'team'}}])assert.equal(validProjectPrice({...price,...patch}),false);
});
test('paid packs are account-bound, priced grants; duplicate notifications cannot add credits',async()=>{
  const grants=await paidProjectPacks(stripeFixture([session,session,{...session,id:'cs_second',created:2000}]),'cus_owner','user_owner','price_project');
  assert.deepEqual(grants,[{id:'cs_pack',created:1000,limit:20},{id:'cs_second',created:2000,limit:20}]);
  const invalid=[{status:'open'},{payment_status:'unpaid'},{payment_status:'no_payment_required'},{mode:'subscription'},{customer:'cus_other'},{client_reference_id:'user_other'},{metadata:{...session.metadata,clerk_user_id:'user_other'}},{metadata:{...session.metadata,price_id:'price_old'}},{metadata:{...session.metadata,plan:'team'}},{metadata:{...session.metadata,app:'other'}}];
  for(const patch of invalid)assert.deepEqual(await paidProjectPacks(stripeFixture([{...session,...patch}]),'cus_owner','user_owner','price_project'),[]);
  for(const patch of [{quantity:2},{amount_subtotal:1900},{price:{id:'price_team'}},{currency:'eur'}])assert.deepEqual(await paidProjectPacks(stripeFixture([session],{...item,...patch}),'cus_owner','user_owner','price_project'),[]);
});
test('partial/full refunds, disputes, pending or mismatched payments cannot fund new extractions',async()=>{
  for(const patch of [{refunded:true},{amount_refunded:100},{disputed:true},{paid:false},{captured:false},{status:'pending'},{customer:'cus_other'},{currency:'eur'}])assert.deepEqual(await paidProjectPacks(stripeFixture([session],item,{...payment,latest_charge:{...charge,...patch}}),'cus_owner','user_owner','price_project'),[]);
  for(const patch of [{status:'processing'},{amount_received:14899},{customer:'cus_other'},{currency:'eur'},{latest_charge:null}])assert.deepEqual(await paidProjectPacks(stripeFixture([session],item,{...payment,...patch}),'cus_owner','user_owner','price_project'),[]);
});
test('purchase history beyond the first Stripe page is examined',async()=>{
  const old=Array.from({length:105},(_,i)=>({...session,id:`cs_legacy_${i}`,mode:'subscription'}));
  assert.equal((await paidProjectPacks(stripeFixture([...old,session]),'cus_owner','user_owner','price_project'))[0].id,'cs_pack');
});
test('pack credits do not reset with time, and repurchasing gives a separate allowance',async()=>{
  const {store,data}=counterFixture();
  for(let i=0;i<20;i++)await reserveAllowance(store,'cs_first',20,'Used',1000);
  await assert.rejects(()=>reserveAllowance(store,'cs_first',20,'Used',1000+86400000*90),/Used/);
  await reserveAllowance(store,'cs_second',20,'Used',1000+86400000*90);
  assert.equal(data.get('cs_first')!.value.count,20);assert.equal(data.get('cs_second')!.value.count,1);
});
test('concurrent extractions use legacy credits first, then packs, without overdraw',async()=>{
  const {store,data}=counterFixture();
  await store.write('legacy',{count:9,minute:0,minuteCount:0},null);await store.write('pack',{count:19,minute:0,minuteCount:0},null);
  const allowances=[{key:'legacy',used:9,limit:10,persistent:false},{key:'pack',used:19,limit:20,persistent:true}];
  const results=await Promise.allSettled(Array.from({length:8},()=>reserveAvailableExtraction(allowances,()=>store)));
  assert.equal(results.filter(result=>result.status==='fulfilled').length,2);
  assert.equal(data.get('legacy')!.value.count,10);assert.equal(data.get('pack')!.value.count,20);
  await assert.rejects(()=>reserveAvailableExtraction(allowances,()=>store),/Buy another Project Pack/);
  await assert.rejects(()=>reserveAvailableExtraction(allowances,()=>({...store,read:async()=>{throw new Error('offline');}})),/offline/);
});


test('new checkout is one-time, fixed-quantity and server-priced; team/client price overrides are rejected',()=>{
  assert.equal(isProjectPurchase({plan:'project'}),true);
  for(const body of [null,[],{}, {plan:'team'}, {plan:'starter'}, {plan:'project',price:'price_cheaper'}, {plan:'project',quantity:100}])assert.equal(isProjectPurchase(body),false);
  const params=projectCheckoutParameters({userId:'user_owner',customerId:'cus_owner',priceId:'price_project',origin:'https://www.levelr.app',automaticTax:false});
  assert.equal(params.mode,'payment');assert.deepEqual(params.line_items,[{price:'price_project',quantity:1}]);
  assert.equal(params.subscription_data,undefined);assert.equal(params.metadata!.clerk_user_id,'user_owner');assert.equal(params.invoice_creation!.enabled,true);
  assert.equal(params.success_url,'https://www.levelr.app/analyze?checkout=success');
});
