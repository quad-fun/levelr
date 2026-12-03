import { normalizeExtraction, reviewAnalysis } from './analysis/extraction';
import { applyServices } from './analysis/services';
const costs = [{ name: 'Atlas Construction', base: 40000, supervision: 2500, weekend: 900 }, { name: 'Beacon Builders', base: 37000, supervision: 6500, weekend: 1200 }];
export function demoBids(supervision = false, weekend = false, custom = 0, customName = 'Independent testing') {
  return costs.map(cost => {
    const source = (quote: string, page = 1) => ({ quote, page, sheet: null, cell: null });
    const item = (description: string, amount: number, included: 'yes' | 'no', quote: string) => ({ description, amount, category_code: null, included_in_total: included, is_subtotal: false, source: source(quote) });
    const extraction = { contractor_name: cost.name, project_name: 'Studio fit-out', total_amount: cost.base, currency: 'USD', total_source: source(`Base bid: USD ${cost.base.toLocaleString('en-US')}.00.`), line_items: [item('Interior fit-out works', cost.base, 'yes', `Interior fit-out works: USD ${cost.base.toLocaleString('en-US')}.00 included.`), item('Additional site supervision', cost.supervision, 'no', `Optional additional site supervision: add USD ${cost.supervision.toLocaleString('en-US')}.00 to the base bid.`), item('Weekend access', cost.weekend, 'no', `Optional weekend access: add USD ${cost.weekend.toLocaleString('en-US')}.00 to the base bid.`)], exclusions: [{ text: 'Independent testing', source: source('Independent testing by owner; excluded from our price.') }], assumptions: [], document_quality: 'professional_typed', uncertainties: [] };
    const normalized = normalizeExtraction(extraction, 'construction', cost.name === costs[0].name ? 'atlas-sample.pdf' : 'beacon-sample.pdf', 'synthetic-demo');
    const reviewed = reviewAnalysis(normalized, cost.name, cost.base, 'Prepared synthetic demonstration. Optional services confirmed as incremental additions; custom allowance is user-entered.', 'USD');
    // Fixed timestamp makes the public demonstration repeatable, without creating stored history.
    reviewed.trust!.reviewedAt = '2026-12-03T00:00:00.000Z';
    return applyServices(reviewed, { selectedOptions: [...(supervision ? [1] : []), ...(weekend ? [2] : [])], custom: custom ? [{ id: 'demo-custom', description: customName.trim() || 'Custom service', amount: custom, selected: true }] : [] });
  });
}
