import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoScenarios, detailedDemoBids, proposalPage, type DemoKind } from '../src/lib/detailed-demo';
import { bidPricing } from '../src/lib/analysis/services';
import { buildDetailedDemoWorkbook } from '../src/lib/demo-export';
import ExcelJS from 'exceljs';
for(const kind of ['design','trade','construction'] as DemoKind[]) {
  test(`${kind} sample reconciles all three base prices without estimates`,()=>{
    const bids=detailedDemoBids(kind);
    assert.equal(bids.length,3);
    for(const bid of bids){assert.equal(bid.trust!.difference,0);assert.equal(bid.trust!.extractedTotal,bid.total_amount);assert.equal(bid.discipline,kind);assert.equal(bid.trust!.extraction.line_items.filter(item=>item.included_in_total==='yes').reduce((n,item)=>n+(item.amount??0),0),bid.total_amount);}
  });
  test(`${kind} reference flags and extracted quotations exist on the referenced sample page`,()=>{
    for(const bid of demoScenarios[kind].bids){
      for(const flag of bid.flags){assert.ok(proposalPage(bid,flag.page!,kind).includes(flag.quote),`${bid.name}: ${flag.title}`);assert.ok(flag.question.length>20);}
      for(const item of bid.items)assert.ok(proposalPage(bid,item.page!,kind).includes(item.detail));
    }
  });
  test(`${kind} export preserves detailed scope, review flags, source quotations and adjustments`,async()=>{
    const selected=demoScenarios[kind].options.filter(option=>option.recommended).map(option=>option.id);
    const bids=detailedDemoBids(kind,selected,'Owner allowance',[1000,null,0]);
    const book=await buildDetailedDemoWorkbook(kind,bids,selected);const reopened=new ExcelJS.Workbook();await reopened.xlsx.load(await book.xlsx.writeBuffer());
    assert.ok(reopened.getWorksheet(kind==='design'?'AIA phase detail':kind==='construction'?'CM scope detail':'Trade scope detail'));
    assert.equal(reopened.getWorksheet('Review flags')!.rowCount,16);
    assert.equal(reopened.getWorksheet('Summary')!.getCell('E5').result,bidPricing(bids[0]).adjusted);
    assert.equal(reopened.getWorksheet('Review flags')!.getCell('F5').value,demoScenarios[kind].bids[0].flags[0].quote);
    assert.equal(bidPricing(bids[1]).custom,0);assert.equal(bidPricing(bids[2]).custom,0);
  });
}
test('design sample uses five AIA-style phases with architecture and MEP fees, and respects already included options',()=>{
  assert.deepEqual(demoScenarios.design.groups.map(group=>group.id),['SD','DD','CD','BN','CA']);
  const bids=detailedDemoBids('design',['visits','filing','structural']);
  assert.deepEqual(bids.map(bid=>bidPricing(bid).adjusted),[138000,142000,139500]);
  assert.deepEqual(detailedDemoBids('design').map(bid=>bidPricing(bid).adjusted),[130000,118000,139500]);
  assert.equal(bidPricing(bids[2]).options,0);
});
test('trade sample leaves unpriced rigging excluded and visible after selecting every option',()=>{
  const bids=detailedDemoBids('trade',['tab','bms','rigging']);
  assert.deepEqual(bids.map(bid=>bidPricing(bid).adjusted),[188500,189500,192000]);
  assert.ok(bids[1].trust!.extraction.line_items.some(item=>item.amount===null && item.description.includes('rigging')));
  assert.ok(bids[1].trust!.issues.some(issue=>issue.includes('Crane / rigging is unpriced')));
});

test('real comparisons use reviewed facts, preserve unknowns and do not invent included services',async()=>{
  const { comparisonView }=await import('../src/lib/comparison-view');
  const bids=detailedDemoBids('design');
  const original=JSON.stringify(bids);
  const view=comparisonView(bids);
  assert.equal(view.bids[0].base,bids[0].total_amount);
  assert.ok(view.groups.some(group=>group.id==='SD'));
  assert.equal(view.bids[1].flags[0].quote,bids[1].trust!.extraction.review_flags[0].source.quote);
  assert.equal(view.bids[1].flags[0].page,3);
  const option=view.options.find(option=>option.name.includes('Permit filing'))!;
  assert.ok(option); assert.ok(!view.includedOptions![option.id].includes(2)); // Different wording does not prove an inclusion.
  assert.equal(JSON.stringify(bids),original);
  const book=await buildDetailedDemoWorkbook('design',bids,[],view);
  assert.ok(!String(book.getWorksheet('Summary')!.getCell('A1').value).includes('synthetic'));
  assert.match(String(book.getWorksheet('Review flags')!.getCell('A2').value),/Reviewed proposal data/);
});


test('CM insurance addition changes price ranking without double counting included premiums',async()=>{
  const { comparisonView }=await import('../src/lib/comparison-view');
  const base=detailedDemoBids('construction');
  const view=comparisonView(base);
  assert.equal(view.kind,'construction');
  assert.equal(view.title,'Construction / CM scope comparison');
  const liability=view.options.find(option=>option.name.includes('GL + umbrella'))!;
  assert.deepEqual(view.includedOptions![liability.id],[0,2]);
  const leveled=detailedDemoBids('construction',['insurance']);
  assert.deepEqual(base.map(bid=>bidPricing(bid).adjusted),[53500000,52200000,53800000]);
  assert.deepEqual(leveled.map(bid=>bidPricing(bid).adjusted),[53500000,53950000,53800000]);
  assert.deepEqual(leveled.map(bid=>bidPricing(bid).options),[0,1750000,0]);
  assert.equal(leveled[1].trust!.extraction.line_items.find(item=>item.category_code==='INSURANCE')!.included_in_total,'no');
  assert.ok(leveled.every(bid=>bid.trust!.extraction.review_flags.some(flag=>flag.title.includes('Builders risk'))));
  assert.ok(leveled[2].trust!.extraction.review_flags.some(flag=>flag.title.includes('$100,000')));
  const book=await buildDetailedDemoWorkbook('construction',leveled,['insurance']);
  const reopened=new ExcelJS.Workbook();await reopened.xlsx.load(await book.xlsx.writeBuffer());
  assert.equal(reopened.getWorksheet('Summary')!.getCell('E6').result,53950000);
  assert.ok(reopened.getWorksheet('CM scope detail'));
  assert.ok(reopened.getWorksheet('Review flags')!.getSheetValues().flat(2).some(value=>String(value).includes('3.5% of the USD 50,000,000.00')));
});
