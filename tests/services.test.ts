import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeExtraction, reviewAnalysis } from '../src/lib/analysis/extraction';
import { applyServices, bidPricing } from '../src/lib/analysis/services';
import { compareReviewedBids } from '../src/lib/analysis/compare-bids';
import { buildReviewedWorkbook } from '../src/lib/analysis/reviewed-workbook';
import ExcelJS from 'exceljs';
const source = { quote: 'Quoted fee', page: 1, sheet: null, cell: null };
function bid() {
  const item = { description: 'Base works', amount: 100, included_in_total: 'yes', category_code: null, is_subtotal: false, source };
  return reviewAnalysis(normalizeExtraction({ contractor_name: 'Atlas', project_name: null, total_amount: 100, currency: 'USD', total_source: source, line_items: [item, { ...item, description: 'Optional inspections', amount: 20.25, included_in_total: 'no' }, { ...item, description: 'Deduct alternate', amount: -5.10, included_in_total: 'no' }, { ...item, description: 'Unpriced service', amount: null, included_in_total: 'no' }, { ...item, description: 'Subtotal', is_subtotal: true, included_in_total: 'no' }], exclusions: [], assumptions: [], document_quality: 'professional_typed', uncertainties: [] }, 'construction', 'bid.pdf', 'test'), 'Atlas', 100, 'Checked source and add/deduct prices.', 'USD');
}
const services = { selectedOptions: [1, 2], custom: [{ id: 'custom-1', description: 'Owner-provided testing', amount: 10.11, selected: true }] };
test('selected incremental options and custom services adjust totals without changing base or original facts', () => {
  const original = bid(); const adjusted = applyServices(original, services);
  assert.deepEqual(bidPricing(adjusted), { base: 100, options: 15.15, custom: 10.11, adjusted: 125.26 });
  assert.equal(original.trust!.services, undefined); assert.equal(adjusted.total_amount, 100);
  assert.equal(adjusted.trust!.extraction.total_amount, 100);
  assert.equal(compareReviewedBids([adjusted, original]).bid_comparison_matrix['Atlas [1]'].total_amount, 125.26);
  assert.equal(bidPricing(applyServices(adjusted, { selectedOptions: [], custom: services.custom.map(s => ({ ...s, selected: false })) })).adjusted, 100);
});
test('included rows, subtotals, unknown prices, duplicate options and invalid custom values cannot be added', () => {
  for (const selectedOptions of [[0], [3], [4], [500], [1, 1]]) assert.throws(() => applyServices(bid(), { selectedOptions, custom: [] }));
  for (const amount of [null, NaN, Infinity, -200, Number.MAX_SAFE_INTEGER]) assert.throws(() => applyServices(bid(), { selectedOptions: [], custom: [{ id: 'x', description: 'Custom', amount, selected: true }] }));
  assert.throws(() => applyServices(bid(), { selectedOptions: [], custom: [{ id: 'x', description: '', amount: 10, selected: true }] }));
});
test('Excel single analysis and comparison preserve money, evidence and cached formula totals after reopening', async () => {
  const adjusted = applyServices(bid(), services);
  for (const bids of [[adjusted], [adjusted, bid()]]) {
    const book = await buildReviewedWorkbook(bids, 'Test bid review');
    const reopened = new ExcelJS.Workbook(); await reopened.xlsx.load(await book.xlsx.writeBuffer());
    const summary = reopened.getWorksheet('Summary')!;
    assert.equal(summary.getCell('B5').value, 100); assert.equal(summary.getCell('E5').result, 125.26);
    assert.equal(summary.getCell('E5').formula, 'SUM(B5:D5)'); assert.equal(summary.getCell('E5').numFmt, '#,##0.00;[Red](#,##0.00);0.00');
    assert.equal(reopened.getWorksheet('Evidence')!.getCell('H5').value, 'Quoted fee');
    const view = reopened.getWorksheet('Evidence')!.views[0]; assert.ok('ySplit' in view && view.ySplit === 4);
    assert.ok(reopened.getWorksheet('Services')!.getCell('C8').value === 'Owner-provided testing');
  }
});

test('fractional cents are rounded consistently before workbook and comparison sums', async () => {
  const value = bid(); value.total_amount = 100.005; value.trust!.reviewedItems![1].amount = 20.255;
  const adjusted = applyServices(value, { selectedOptions: [1], custom: [] });
  assert.deepEqual(bidPricing(adjusted), { base: 100.01, options: 20.26, custom: 0, adjusted: 120.27 });
  const book = await buildReviewedWorkbook([adjusted], 'Rounding check');
  assert.equal(book.getWorksheet('Summary')!.getCell('B5').value, 100.01);
  assert.equal(book.getWorksheet('Services')!.getCell('D5').value, 20.26);
});
