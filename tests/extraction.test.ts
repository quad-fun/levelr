import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractionSchema, normalizeExtraction, reviewAnalysis, sourceMatches } from '../src/lib/analysis/extraction';
import { compareReviewedBids } from '../src/lib/analysis/compare-bids';
const source = { quote: 'Concrete 100.00', page: null, sheet: null, cell: null };
function raw() { return { contractor_name: 'Atlas', project_name: 'Test', total_amount: 150, currency: 'USD', total_source: { ...source, quote: 'Total 150.00' }, line_items: [{ description: 'Concrete', amount: 100, category_code: '03', included_in_total: 'yes', is_subtotal: false, source }, { description: 'Permits', amount: null, category_code: '01', included_in_total: 'unknown', is_subtotal: false, source: { ...source, quote: 'Permits: not priced' } }], exclusions: [], assumptions: [], document_quality: 'professional_typed', uncertainties: [] }; }
function normalize(value: unknown = raw()) { return normalizeExtraction(value, 'construction', 'bid.txt', 'test-model', 'Concrete 100.00\nTotal 150.00\nPermits: not priced'); }
test('unknown prices stay null; no missing costs or divisions are invented', () => {
  const result = normalize();
  assert.equal(result.trust!.extraction.line_items[1].amount, null);
  assert.equal(result.csi_divisions['01'], undefined);
  assert.equal(result.trust!.extractedTotal, 100);
  assert.equal(result.trust!.difference, 50);
  assert.equal(result.total_amount, 150);
  assert.equal(result.trust!.status, 'needs_review');
});
test('subtotals and alternates do not get double-counted', () => {
  const value = raw();
  value.line_items.push({ ...value.line_items[0], description: 'Subtotal', amount: 100, is_subtotal: true });
  value.line_items.push({ ...value.line_items[0], description: 'Alternate', amount: 200, included_in_total: 'no' });
  assert.equal(normalize(value).trust!.extractedTotal, 100);
});
test('stated total can be unknown; malformed numbers and unexpected fields are rejected', () => {
  const value = { ...raw(), total_amount: null, total_source: null };
  assert.equal(normalize(value).trust!.extraction.total_amount, null);
  assert.ok(normalize(value).trust!.issues.some(issue => issue.includes('stated bid total')));
  assert.throws(() => extractionSchema.parse({ ...raw(), total_amount: NaN }));
  assert.throws(() => extractionSchema.parse({ ...raw(), total_amount: '150' }));
  assert.throws(() => extractionSchema.parse({ ...raw(), invented_price: 400 }));
});
test('unmatched evidence is flagged, not treated as verified', () => {
  const value = raw(); value.line_items[0].source = { ...source, quote: 'Invented quotation' };
  assert.ok(normalize(value).trust!.issues.some(issue => issue.includes('could not be matched')));
  assert.equal(sourceMatches(source, 'Concrete 100.00'), true);
  assert.equal(sourceMatches(source), null);
});
test('review requires rationale, preserves original facts, and records corrected values', () => {
  const result = normalize();
  assert.throws(() => reviewAnalysis(result, 'Atlas', 100, ''), /Record how/);
  const reviewed = reviewAnalysis(result, 'Atlas amended', 100, 'Verified against signed addendum.', 'USD');
  assert.equal(reviewed.trust!.status, 'reviewed');
  assert.equal(reviewed.trust!.extraction.total_amount, 150);
  assert.equal(reviewed.total_amount, 100);
  assert.equal(reviewed.trust!.correctedTotal, 100);
  assert.equal(result.trust!.status, 'needs_review');
});
test('comparisons reject unreviewed, mixed-currency and mixed-discipline bids', () => {
  const a = reviewAnalysis(normalize(), 'Atlas', 150, 'Checked source.', 'USD');
  const b = reviewAnalysis(normalize(), 'Beacon', 140, 'Checked source.', 'USD');
  assert.throws(() => compareReviewedBids([normalize(), b]), /Review each/);
  assert.throws(() => compareReviewedBids([a, { ...b, trust: { ...b.trust!, reviewedCurrency: 'EUR' } }]), /same stated currency/);
  assert.throws(() => compareReviewedBids([a, { ...b, discipline: 'design' }]), /same discipline/);
  assert.match(compareReviewedBids([a, b]).summary, /10.00 USD/);
  assert.match(compareReviewedBids([a, b]).summary, /not scope-adjusted/);
});
test('reviewed line-item corrections recompute sums without altering the source extraction', () => {
  const a = normalize(); const items = a.trust!.extraction.line_items.map(item => ({ ...item, amount: item.description === 'Concrete' ? 120 : item.amount }));
  const reviewed = reviewAnalysis(a, 'Atlas', 150, 'Concrete corrected from the original.', 'USD', items);
  assert.equal(reviewed.trust!.extractedTotal, 120);
  assert.equal(reviewed.trust!.difference, 30);
  assert.equal(reviewed.trust!.extraction.line_items[0].amount, 100);
  assert.equal(reviewed.trust!.reviewedItems![0].amount, 120);
});

test('review findings retain exact evidence; fabricated quotations are flagged',()=>{
  const value={...raw(),review_flags:[{title:'Permit price unclear',level:'Clarify',observation:'Permit assistance is not priced.',question:'What is the permit assistance price?',source:{...source,quote:'Permits: not priced'}}]};
  const result=normalize(value);
  assert.equal(result.trust!.extraction.review_flags[0].source.quote,'Permits: not priced');
  assert.equal(result.total_amount,150);
  assert.ok(result.trust!.issues.some(issue=>issue.includes('Permit price unclear')));
  value.review_flags[0].source.quote='This quotation is invented';
  assert.ok(normalize(value).trust!.issues.some(issue=>issue.includes('could not be matched')));
});
