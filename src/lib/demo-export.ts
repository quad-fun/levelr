import type { AnalysisResult } from '@/types/analysis';
import { demoScenarios, type DemoKind, type DemoScenario } from './detailed-demo';
import { buildReviewedWorkbook } from './analysis/reviewed-workbook';
export async function buildDetailedDemoWorkbook(kind:DemoKind,bids:AnalysisResult[],selected:string[],scenarioOverride?:DemoScenario) {
  const scenario=scenarioOverride??demoScenarios[kind];const book=await buildReviewedWorkbook(bids,`${scenario.project} · ${kind==='design'?'AIA design / engineering':kind==='construction'?'CM / insurance':'HVAC trades'} · ${scenarioOverride?'reviewed':'synthetic'}`);
  function sheet(name:string,widths:number[],headers:string[]) {
    const ws=book.addWorksheet(name,{views:[{state:'frozen',ySplit:4,xSplit:1,showGridLines:false}],pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:4'}});
    ws.columns=widths.map(width=>({width}));ws.mergeCells(1,1,1,widths.length);ws.getCell('A1').value=`${scenario.title} · ${name}`;ws.getRow(1).height=30;ws.getCell('A1').font={name:'Arial',size:14,bold:true,color:{argb:'FFFFFFFF'}};ws.getCell('A1').fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF172B4D'}};
    ws.mergeCells(2,1,2,widths.length);ws.getCell('A2').value=scenarioOverride?'Reviewed proposal data. Unpriced exclusions stay unresolved; selected allowances do not verify scope.':'Prepared synthetic proposals. Prices are illustrative. Unpriced exclusions stay unresolved; selected allowances do not verify scope.';ws.getCell('A2').alignment={wrapText:true,vertical:'middle'};ws.getRow(2).height=32;
    ws.getRow(4).values=headers;ws.getRow(4).height=32;ws.getRow(4).eachCell(cell=>{cell.font={name:'Arial',size:10,bold:true,color:{argb:'FFFFFFFF'}};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF254B70'}};cell.alignment={wrapText:true,vertical:'middle'};});return ws;
  }
  const breakdown=sheet(kind==='design'?'AIA phase detail':kind==='construction'?'CM scope detail':'Trade scope detail',[30,55,...scenario.bids.map(()=>22)],['Phase / system','Scope',...scenario.bids.map(bid=>bid.name)]);
  for(const group of scenario.groups){const totals=scenario.bids.map(bid=>{const items=bid.items.filter(item=>item.group===group.id&&item.included);return !items.length?'Not itemized':items.some(item=>item.amount===null)?'Includes unpriced scope':items.reduce((sum,item)=>sum+(item.amount??0),0);});const row=breakdown.addRow([`${group.id} · ${group.label}`,'Included phase / system subtotal',...totals]);row.font={name:'Arial',size:10,bold:true};
    const labels=[...new Set(scenario.bids.flatMap(bid=>bid.items.filter(item=>item.group===group.id).map(item=>item.label)))];
    for(const label of labels)breakdown.addRow([group.id,label,...scenario.bids.map(bid=>{const item=bid.items.find(item=>item.group===group.id&&item.label===label);return item?.included?item.amount??'Not priced':item?.option?'Additional service':'Not in base';})]);
  }
  const flags=sheet('Review flags',[30,17,40,65,75,70,30,30],['Bidder','Flag type','Finding','Review note','Question for bidder',scenarioOverride?'Source quotation':'Exact sample quotation','Reference','Option status']);
  scenario.bids.forEach(bid=>bid.flags.forEach(flag=>flags.addRow([bid.name,flag.level,flag.title,flag.observation,flag.question,flag.quote,`${bid.file}, ${flag.location??`p. ${flag.page??'?'}`}`,flag.option&&selected.includes(flag.option)?'Selected where priced; confirm scope':'Needs confirmation'])));
  // Add the specific review questions to the standard clarification sheet, alongside its source-based prompts.
  const questions=book.getWorksheet('Clarifications')!;
  scenario.bids.forEach(bid=>bid.flags.forEach(flag=>questions.addRow([`${bid.name}: ${flag.question}`,null])));
  for(const ws of [breakdown,flags,questions]){ws.autoFilter={from:{row:4,column:1},to:{row:ws.rowCount,column:ws.columnCount}};ws.eachRow((row,number)=>{if(number<=4)return;let height=30;row.eachCell(cell=>{cell.font={name:'Arial',size:10,bold:ws===breakdown&&String(row.getCell(2).value).includes('subtotal')};cell.alignment={wrapText:true,vertical:'top',horizontal:typeof cell.value==='number'?'right':'left'};if(typeof cell.value==='number')cell.numFmt='#,##0.00;[Red](#,##0.00);0.00';if(number%2===1)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF1F5F9'}};const chars=(ws.getColumn(cell.col).width??20)-2;height=Math.max(height,String(cell.value??'').split('\n').reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/chars)),0)*15+10);});row.height=Math.min(409,height);});}
  return book;
}
export async function downloadDetailedDemo(kind:DemoKind,bids:AnalysisResult[],selected:string[],scenarioOverride?:DemoScenario) {
  const book=await buildDetailedDemoWorkbook(kind,bids,selected,scenarioOverride);const buffer=await book.xlsx.writeBuffer();const url=URL.createObjectURL(new Blob([new Uint8Array(buffer)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const link=document.createElement('a');link.href=url;link.download=`levelr-${kind==='design'?'aia-design':kind==='construction'?'cm-insurance':'trade'}-${scenarioOverride?'reviewed':'sample'}.xlsx`;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
