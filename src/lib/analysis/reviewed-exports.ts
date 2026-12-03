import type { AnalysisResult } from '@/types/analysis';
import { compareReviewedBids } from './compare-bids';
import { currencyOf, effectiveItems } from './extraction';
export function clarificationQuestions(bids: AnalysisResult[]) {
  const comparison = compareReviewedBids(bids);
  return [
    ...comparison.scope_gaps.map(gap => `Please confirm whether your bid includes “${gap.description}” and identify its price/location. Different wording may explain its absence from the comparison.`),
    ...bids.flatMap(bid => [
      ...(bid.exclusions ?? []).map(text => `${bid.contractor_name}: Please confirm the cost and responsibility for this exclusion: ${text}`),
      ...effectiveItems(bid).filter(item => item.amount === null || item.included_in_total === 'unknown').map(item => `${bid.contractor_name}: Please clarify price and inclusion for “${item.description}”.`),
    ]),
  ];
}
export async function exportReviewedBids(bids: AnalysisResult[], format: 'xlsx' | 'pdf', title: string) {
  const comparison = compareReviewedBids(bids);
  const questions = [...new Set(clarificationQuestions(bids))];
  const summary = bids.map(bid => [bid.contractor_name, bid.total_amount, currencyOf(bid), bid.trust!.sourceFile, bid.trust!.reviewedAt!, bid.trust!.difference === null ? 'Unknown' : String(bid.trust!.difference)]);
  const lines = bids.flatMap(bid => effectiveItems(bid).map(item => [bid.contractor_name, item.description, item.amount ?? 'Not stated', item.category_code ?? 'Unclassified', item.included_in_total, item.is_subtotal ? 'Subtotal' : 'Line item', bid.trust!.sourceFile, item.source.page ?? '', item.source.sheet ?? '', item.source.cell ?? '', item.source.quote, 'Quoted by model; reviewed by user. Corrections are recorded separately.']));
  const review = bids.map(bid => [bid.contractor_name, bid.trust!.reviewNotes ?? '', bid.trust!.issues.join('\n'), JSON.stringify(bid.trust!.extraction), JSON.stringify({ total: bid.trust!.correctedTotal, currency: bid.trust!.reviewedCurrency, items: bid.trust!.reviewedItems })]);
  if (format === 'xlsx') {
    const XLSX = await import('xlsx');
    const book = XLSX.utils.book_new();
    const sheets: Array<[string, unknown[][]]> = [
      ['Summary', [[title], ['Stated prices are not scope-adjusted. Reviewed does not imply reconciled or best value.'], [comparison.summary], ['Contractor', 'Reviewed total', 'Currency', 'Source file', 'Reviewed at', 'Unreconciled difference'], ...summary]],
      ['Evidence', [['Contractor', 'Scope', 'Amount', 'Category', 'Included', 'Row type', 'Source file', 'Page', 'Sheet', 'Cell', 'Source quote', 'Evidence status'], ...lines]],
      ['Clarifications', [['Questions for bidders'], ...questions.map(q => [q])]],
      ['Exclusions', [['Contractor', 'Exclusion', 'Source quote'], ...bids.flatMap(bid => bid.trust!.extraction.exclusions.map(item => [bid.contractor_name, item.text, item.source.quote]))]],
      ['Review audit', [['Contractor', 'Reviewer notes', 'Remaining warnings', 'Original extraction', 'User-reviewed corrections'], ...review]],
    ];
    for (const [name, rows] of sheets) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name);
    XLSX.writeFile(book, 'levelr-reviewed-comparison.xlsx');
  } else {
    const { default: jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');
    const pdf = new jsPDF(); pdf.setFontSize(18); pdf.text(title.slice(0, 70) || 'Reviewed bid comparison', 14, 20);
    pdf.setFontSize(9); pdf.text(pdf.splitTextToSize('Reviewed by user. Totals are not scope-adjusted; missing wording does not establish missing scope. Review evidence, unresolved differences and exclusions before making a decision.', 180), 14, 29);
    autoTable(pdf, { startY: 45, head: [['Contractor', 'Reviewed total', 'Currency', 'Source file', 'Reviewed at', 'Difference']], body: summary, styles: { fontSize: 7 } });
    pdf.addPage(); pdf.setFontSize(14); pdf.text('Clarification questions', 14, 20);
    autoTable(pdf, { startY: 27, body: questions.map(q => [q]), styles: { fontSize: 9 } });
    pdf.addPage(); pdf.text('Source evidence and review warnings', 14, 20);
    autoTable(pdf, { startY: 27, head: [['Contractor', 'Scope / amount', 'Source', 'Quote']], body: bids.flatMap(bid => effectiveItems(bid).map(item => [bid.contractor_name, `${item.description}\n${item.amount ?? 'Not stated'} ${currencyOf(bid)}`, `${bid.trust!.sourceFile}\nPage: ${item.source.page ?? '?'} Sheet: ${item.source.sheet ?? '?'} Cell: ${item.source.cell ?? '?'}`, item.source.quote])), styles: { fontSize: 7 } });
    pdf.addPage(); pdf.text('Review notes and remaining warnings', 14, 20);
    autoTable(pdf, { startY: 27, head: [['Contractor', 'Review notes', 'Warnings']], body: review.map(row => row.slice(0, 3)), styles: { fontSize: 8 } });
    pdf.save('levelr-reviewed-comparison.pdf');
  }
}
