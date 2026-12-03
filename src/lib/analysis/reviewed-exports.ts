import type { AnalysisResult } from '@/types/analysis';
import { compareReviewedBids } from './compare-bids';
import { currencyOf, effectiveItems, isReviewed } from './extraction';
import { bidPricing, serviceRows } from './services';
export function clarificationQuestions(bids: AnalysisResult[]) {
  const comparison = bids.length > 1 ? compareReviewedBids(bids) : null;
  return [
    ...(comparison?.scope_gaps ?? []).map(gap => `Please confirm whether your bid includes “${gap.description}” and identify its price/location. Different wording may explain its absence from the comparison.`),
    ...bids.flatMap(bid => [
      ...(bid.exclusions ?? []).map(text => `${bid.contractor_name}: Please confirm the cost and responsibility for this exclusion: ${text}`),
      ...effectiveItems(bid).filter(item => item.amount === null || item.included_in_total === 'unknown').map(item => `${bid.contractor_name}: Please clarify price and inclusion for “${item.description}”.`),
    ]),
  ];
}
export async function exportReviewedBids(bids: AnalysisResult[], format: 'xlsx' | 'pdf', title: string) {
  if (bids.length > 1) compareReviewedBids(bids);
  if (!bids.length || bids.length > 5 || bids.some(bid => !isReviewed(bid))) throw new Error('Export one to five reviewed bids.');
  const questions = [...new Set(clarificationQuestions(bids))];
  const summary = bids.map(bid => [bid.contractor_name, bidPricing(bid).base, bidPricing(bid).options, bidPricing(bid).custom, bidPricing(bid).adjusted, currencyOf(bid)]);
  const review = bids.map(bid => [bid.contractor_name, bid.trust!.reviewNotes ?? '', bid.trust!.issues.join('\n'), JSON.stringify(bid.trust!.extraction), JSON.stringify({ total: bid.trust!.correctedTotal, currency: bid.trust!.reviewedCurrency, items: bid.trust!.reviewedItems })]);
  if (format === 'xlsx') {
    const { buildReviewedWorkbook } = await import('./reviewed-workbook');
    const book = await buildReviewedWorkbook(bids, title);
    const data = await book.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const link = document.createElement('a'); link.href = url; link.download = bids.length === 1 ? 'levelr-reviewed-analysis.xlsx' : 'levelr-reviewed-comparison.xlsx'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } else {
    const { default: jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');
    const pdf = new jsPDF(); pdf.setFontSize(18); pdf.text(title.slice(0, 70) || 'Reviewed bid comparison', 14, 20);
    pdf.setFontSize(9); pdf.text(pdf.splitTextToSize('Reviewed by user. Totals are not scope-adjusted; missing wording does not establish missing scope. Review evidence, unresolved differences and exclusions before making a decision.', 180), 14, 29);
    autoTable(pdf, { startY: 45, head: [['Contractor', 'Base', 'Options', 'Custom', 'Adjusted total', 'Currency']], body: summary, styles: { fontSize: 7 } });
    pdf.addPage(); pdf.setFontSize(14); pdf.text('Optional and custom services', 14, 20);
    autoTable(pdf, { startY: 27, head: [['Contractor', 'Service', 'Type', 'Price', 'Selected']], body: bids.flatMap(bid => serviceRows(bid).map(item => [bid.contractor_name, item.description, item.kind, item.amount ?? 'Not priced', item.selected ? 'Yes' : 'No'])), styles: { fontSize: 8 } });
    pdf.addPage(); pdf.setFontSize(14); pdf.text('Clarification questions', 14, 20);
    autoTable(pdf, { startY: 27, body: questions.map(q => [q]), styles: { fontSize: 9 } });
    pdf.addPage(); pdf.text('Source evidence and review warnings', 14, 20);
    autoTable(pdf, { startY: 27, head: [['Contractor', 'Scope / amount', 'Source', 'Quote']], body: bids.flatMap(bid => effectiveItems(bid).map(item => [bid.contractor_name, `${item.description}\n${item.amount ?? 'Not stated'} ${currencyOf(bid)}`, `${bid.trust!.sourceFile}\nPage: ${item.source.page ?? '?'} Sheet: ${item.source.sheet ?? '?'} Cell: ${item.source.cell ?? '?'}`, item.source.quote])), styles: { fontSize: 7 } });
    pdf.addPage(); pdf.text('Review notes and remaining warnings', 14, 20);
    autoTable(pdf, { startY: 27, head: [['Contractor', 'Review notes', 'Warnings']], body: review.map(row => row.slice(0, 3)), styles: { fontSize: 8 } });
    pdf.save('levelr-reviewed-comparison.pdf');
  }
}
