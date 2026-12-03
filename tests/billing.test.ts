import { test } from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import { paidPeriod, validPrice, reserveMonthlyExtraction } from '../src/lib/billing/policy';
import type { Counter, CounterStore } from '../src/lib/ai/quota-core';
import { demoBids } from '../src/lib/demo-bids';
import { bidPricing } from '../src/lib/analysis/services';
const now = 1000000;
const subscription = { id: 'sub_test', status: 'active', pause_collection: null, items: { data: [{ quantity: 1, price: { id: 'price_starter' }, current_period_start: 900, current_period_end: 2000 }] } };
test('paid access requires active, matching-price, current-period single-seat subscription', () => {
  assert.deepEqual(paidPeriod([subscription], 'price_starter', now), { subscriptionId: 'sub_test', start: 900, end: 2000 });
  for (const status of ['past_due', 'canceled', 'incomplete', 'unpaid', 'trialing', 'paused']) assert.equal(paidPeriod([{ ...subscription, status }], 'price_starter', now), null);
  assert.equal(paidPeriod([subscription], 'price_other', now), null);
  assert.equal(paidPeriod([subscription], 'price_starter', 2000000), null);
  assert.equal(paidPeriod([subscription], 'price_starter', 800000), null);
  assert.equal(paidPeriod([{ ...subscription, pause_collection: { behavior: 'void' } }], 'price_starter', now), null);
  assert.equal(paidPeriod([{ ...subscription, items: { data: [{ ...subscription.items.data[0], quantity: 2 }] } }], 'price_starter', now), null);
});
test('checkout price validation rejects accidental old $299, wrong currencies and annual prices', () => {
  const price = { active: true, metadata: { included_extractions: '10' }, currency: 'usd', unit_amount: 1900, type: 'recurring', recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' } };
  assert.equal(validPrice(price), true);
  for (const patch of [{ unit_amount: 29900 }, { currency: 'eur' }, { active: false }, { recurring: null }, { recurring: { ...price.recurring, interval: 'year' } }]) assert.equal(validPrice({ ...price, ...patch }), false);
});
test('monthly allowance survives concurrent requests and resets only for a new billing-period key', async () => {
  const data = new Map<string, { value: Counter; version: string }>(); let version = 0;
  const store: CounterStore = { read: async key => { const row = data.get(key); return row ? { value: { ...row.value }, version: row.version } : null; }, write: async (key, value, previous) => { if ((data.get(key)?.version ?? null) !== previous) return false; data.set(key, { value, version: String(++version) }); return true; } };
  for (let i = 0; i < 9; i++) await reserveMonthlyExtraction(store, 'period-1');
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => reserveMonthlyExtraction(store, 'period-1')));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1); assert.equal(data.get('period-1')!.value.count, 10);
  await assert.rejects(() => reserveMonthlyExtraction(store, 'period-1'), /billing month/);
  await reserveMonthlyExtraction(store, 'period-2'); assert.equal(data.get('period-2')!.value.count, 1);
  await assert.rejects(() => reserveMonthlyExtraction({ ...store, read: async () => { throw new Error('offline'); } }, 'period-1'), /offline/);
});
test('Stripe signatures reject tampering and stale timestamps', () => {
  const stripe = new Stripe('sk_test_fixture'); const secret = 'whsec_fixture';
  const payload = JSON.stringify({ id: 'evt_test', type: 'customer.subscription.updated', data: { object: subscription } });
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
  assert.equal(stripe.webhooks.constructEvent(payload, header, secret).id, 'evt_test');
  assert.throws(() => stripe.webhooks.constructEvent(payload.replace('active', 'canceled'), header, secret));
  const stale = stripe.webhooks.generateTestHeaderString({ payload, secret, timestamp: Math.floor(Date.now() / 1000) - 600 });
  assert.throws(() => stripe.webhooks.constructEvent(payload, stale, secret));
});
test('public sample uses real pricing logic: options reverse price order and preserve source quotes', () => {
  assert.deepEqual(demoBids().map(bid => bidPricing(bid).adjusted), [40000, 37000]);
  const bids = demoBids(true, false, 800);
  assert.deepEqual(bids.map(bid => bidPricing(bid).adjusted), [43300, 44300]);
  assert.match(bids[1].trust!.extraction.line_items[1].source.quote, /6,500/);
  assert.equal(bids[0].total_amount, 40000);
});

test('invoice event resolution supports both existing Clover snapshots and current SDK parents',async()=>{
  const {invoiceSubscription}=await import('../src/lib/billing/events');
  assert.equal(invoiceSubscription({subscription:'sub_legacy'} as unknown as Stripe.Invoice),'sub_legacy');
  assert.equal(invoiceSubscription({parent:{subscription_details:{subscription:{id:'sub_current'}}}} as unknown as Stripe.Invoice),'sub_current');
  assert.equal(invoiceSubscription({} as Stripe.Invoice),null);
});
test('unpaid checkout notifications do not grant or synchronize access',async()=>{
  const {resolveEventSubscriptions}=await import('../src/lib/billing/events');
  const event={type:'checkout.session.completed',data:{object:{subscription:'sub_test',payment_status:'unpaid'}}} as Stripe.Event;
  assert.deepEqual(await resolveEventSubscriptions({} as Stripe,event),[]);
});
test('refund notifications resolve through charge, invoice payment and invoice subscription',async()=>{
  const {resolveEventSubscriptions}=await import('../src/lib/billing/events');
  const stripe={charges:{retrieve:async(id:string)=>{assert.equal(id,'ch_test');return{payment_intent:'pi_test'};}},invoicePayments:{list:async(params:{payment:{payment_intent:string}})=>{assert.equal(params.payment.payment_intent,'pi_test');return{data:[{invoice:'in_test'},{invoice:'in_test'}]};}},invoices:{retrieve:async()=>({parent:{subscription_details:{subscription:'sub_test'}}})}} as unknown as Stripe;
  const event={type:'charge.refunded',data:{object:{id:'ch_test'}}} as Stripe.Event;
  assert.deepEqual(await resolveEventSubscriptions(stripe,event),['sub_test']);
});
