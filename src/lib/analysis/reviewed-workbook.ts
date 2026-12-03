import type { AnalysisResult } from '@/types/analysis';
import { currencyOf, effectiveItems, isReviewed } from './extraction';
import { bidPricing, serviceRows } from './services';
import { clarificationQuestions } from './reviewed-exports';
const money = '#,##0.00;[Red](#,##0.00);0.00';
export async function buildReviewedWorkbook(bids: AnalysisResult[], title: string) {
  if (!bids.length || bids.length > 5 || bids.some(bid => !isReviewed(bid))) throw new Error('Export one to five reviewed bids.');
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook(); book.creator = 'Levelr'; book.created = new Date(); book.calcProperties.fullCalcOnLoad = true;
  function sheet(name: string, widths: number[], headers: string[]) {
    const ws = book.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 4, xSplit: name === 'Summary' ? 0 : 1, showGridLines: false }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:4' } });
    ws.columns = widths.map(width => ({ width }));
    ws.mergeCells(1, 1, 1, widths.length); ws.getCell('A1').value = `${title || 'Reviewed bids'} · ${name}`; ws.getRow(1).height = 30;
    ws.getCell('A1').font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } }; ws.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF172B4D' } };
    ws.mergeCells(2, 1, 2, widths.length); ws.getCell('A2').value = name === 'Summary' ? 'Base + selected options + selected custom services = adjusted total. Confirm equivalent scope before choosing a bidder.' : 'Reviewed export. Original quotes remain separate from user corrections and custom prices.'; ws.getRow(2).height = 32; ws.getCell('A2').alignment = { wrapText: true, vertical: 'middle' };
    ws.getRow(4).values = headers; ws.getRow(4).height = 30;
    ws.getRow(4).eachCell(cell => { cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF254B70' } }; cell.alignment = { vertical: 'middle', wrapText: true }; });
    return ws;
  }
  const summary = sheet('Summary', [32, 19, 19, 19, 21, 12], ['Contractor', 'Base total', 'Selected options', 'Custom services', 'Adjusted total', 'Currency']);
  const services = sheet('Services', [32, 22, 65, 18, 14, 20], ['Contractor', 'Type', 'Service / option', 'Incremental price', 'Selected', 'Applied amount']);
  const evidence = sheet('Evidence', [32, 55, 18, 18, 18, 18, 45, 70], ['Contractor', 'Scope', 'Original amount', 'Reviewed amount', 'In base total?', 'Row type', 'Source location', 'Original source quote']);
  const questions = sheet('Clarifications', [110, 50], ['Question for bidder', 'Response / follow-up']);
  const exclusions = sheet('Exclusions', [32, 65, 75], ['Contractor', 'Exclusion', 'Original source quote']);
  const audit = sheet('Review audit', [32, 30, 65, 65], ['Contractor', 'Field', 'Original / source', 'Reviewed / user adjustment']);
  const totals = bids.map(bid => bidPricing(bid));
  bids.forEach((bid, i) => {
    const trust = bid.trust!; const price = totals[i];
    const first = services.rowCount + 1;
    serviceRows(bid).forEach(item => { const row = services.addRow([bid.contractor_name, item.kind, item.description, item.amount ?? 'Not priced', item.selected ? 'Yes' : 'No', null]); row.getCell(6).value = { formula: `IF(E${row.number}="Yes",ROUND(D${row.number},2),0)`, result: item.selected ? item.amount! : 0 }; });
    const last = services.rowCount;
    const row = summary.addRow([bid.contractor_name, price.base, null, null, null, currencyOf(bid)]); const r = row.number;
    row.getCell(3).value = last < first ? 0 : { formula: `SUMIFS('Services'!F${first}:F${last},'Services'!B${first}:B${last},"Bid option")`, result: price.options };
    row.getCell(4).value = last < first ? 0 : { formula: `SUMIFS('Services'!F${first}:F${last},'Services'!B${first}:B${last},"Custom service")`, result: price.custom };
    row.getCell(5).value = { formula: `SUM(B${r}:D${r})`, result: price.adjusted };
    effectiveItems(bid).forEach((item, index) => {
      const original = trust.extraction.line_items[index];
      const location = `${trust.sourceFile}${item.source.page ? `, p. ${item.source.page}` : ''}${item.source.sheet ? `, ${item.source.sheet}!${item.source.cell ?? '?'}` : ''}`;
      evidence.addRow([bid.contractor_name, item.description, original?.amount ?? 'Not stated', item.amount ?? 'Not stated', item.included_in_total === 'yes' ? 'Yes' : item.included_in_total === 'no' ? 'No (optional)' : 'Unclear', item.is_subtotal ? 'Subtotal (not summed)' : 'Line item', location, original?.source.quote ?? item.source.quote]);
    });
    trust.extraction.exclusions.forEach(item => exclusions.addRow([bid.contractor_name, item.text, item.source.quote]));
    [ ['Contractor', trust.extraction.contractor_name ?? 'Not stated', bid.contractor_name], ['Base total', trust.extraction.total_amount ?? 'Not stated', price.base], ['Currency', trust.extraction.currency ?? 'Not stated', currencyOf(bid)], ['Source total quote', trust.extraction.total_source?.quote ?? 'Not stated', null], ['Source document', trust.sourceFile, null], ['Reviewed at (UTC)', null, trust.reviewedAt ?? ''], ['Review notes', null, trust.reviewNotes ?? ''], ['Remaining warnings', null, trust.issues.join('\n')], ['Base / included items difference', null, trust.difference ?? 'Unknown'] ].forEach(values => audit.addRow([bid.contractor_name, ...values]));
  });
  [...new Set(clarificationQuestions(bids))].forEach(question => questions.addRow([question, null]));
  if (services.rowCount === 4) services.addRow([null, null, 'No optional or custom services.', null, null, null]);
  if (exclusions.rowCount === 4) exclusions.addRow([null, 'None extracted. Confirm exclusions with the bidder.', null]);
  if (questions.rowCount === 4) questions.addRow(['No specific questions generated. Confirm scope and price validity with the bidder.', null]);
  book.eachSheet(ws => {
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: ws.rowCount, column: ws.columnCount } };
    ws.eachRow((row, number) => {
      if (number <= 4) return;
      let height = 28;
      row.eachCell(cell => { cell.font = { name: 'Arial', size: 10, color: { argb: 'FF172B4D' } }; cell.alignment = { vertical: 'top', wrapText: true, horizontal: cell.type === ExcelJS.ValueType.Number || cell.type === ExcelJS.ValueType.Formula ? 'right' : 'left' }; if (number % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }; if (typeof cell.value === 'number' || cell.type === ExcelJS.ValueType.Formula) cell.numFmt = money;
        const chars = (ws.getColumn(cell.col).width ?? 20) - 2; const lines = String(cell.value ?? '').split('\n').reduce((n, text) => n + Math.max(1, Math.ceil(text.length / chars)), 0); height = Math.max(height, lines * 15 + 10);
      });
      row.height = Math.min(409, height);
    });
  });
  summary.getColumn(5).eachCell((cell, row) => { if (row > 4) { cell.font = { name: 'Arial', size: 10, bold: true }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } }; } });
  return book;
}
