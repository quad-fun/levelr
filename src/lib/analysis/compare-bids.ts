import type { AnalysisResult, ComparativeAnalysis } from '@/types/analysis';
import { cents, isReviewed, effectiveItems, currencyOf } from './extraction';
import { bidPricing, serviceRows } from './services';
export function compareReviewedBids(bids: AnalysisResult[]): ComparativeAnalysis {
  if (bids.length < 2 || bids.length > 5) throw new Error('Select between two and five bids.');
  if (bids.some(bid => !isReviewed(bid))) throw new Error('Review each bid against its source before comparing. Older bids must be re-extracted.');
  if (new Set(bids.map(bid => bid.discipline)).size !== 1) throw new Error('Compare bids from the same discipline.');
  const currencies = bids.map(currencyOf);
  if (currencies.some(currency => !currency) || new Set(currencies).size !== 1) throw new Error('All bids need the same stated currency. Review currency before comparing.');
  const names = bids.map((bid, i) => `${bid.contractor_name} [${i + 1}]`);
  const totalCents = bids.map(bid => cents(bidPricing(bid).adjusted));
  const spread = (Math.max(...totalCents) - Math.min(...totalCents)) / 100;
  const scopes = bids.map(bid => new Set([...effectiveItems(bid).filter(item => !item.is_subtotal && item.included_in_total !== 'no'), ...serviceRows(bid).filter(item => item.selected)].map(item => item.description.trim().toLowerCase())));
  const allScopes = [...new Set(scopes.flatMap(scope => [...scope]))];
  const gaps = allScopes.filter(scope => scopes.some(set => !set.has(scope))).map(scope => ({ description: scope, affected_bids: names.filter((_, i) => !scopes[i].has(scope)), estimated_impact: 'Not priced. Wording may differ; confirm whether this scope is included before treating it as missing.' }));
  return {
    summary: `${bids.length} reviewed bids. Adjusted-price spread: ${spread.toFixed(2)} ${currencies[0]}. Totals include selected bid options and custom services, but are not scope-adjusted and do not determine best value. Scope comparisons use exact normalized wording; differences require confirmation.`,
    division_comparisons: {}, major_differences: gaps.slice(0, 10).map(gap => `${gap.description}: not identically described in ${gap.affected_bids.join(', ')}.`), scope_gaps: gaps,
    pricing_explanations: ['No causal pricing explanation has been inferred. Ask bidders to confirm inclusions, exclusions, allowances and alternates.'],
    bid_comparison_matrix: Object.fromEntries(bids.map((bid, i) => [names[i], { total_amount: bidPricing(bid).adjusted, divisions_included: [...new Set(effectiveItems(bid).map(item => item.category_code).filter((code): code is string => !!code))], missing_divisions: [], unique_scope_items: [...scopes[i]].filter(scope => !scopes.some((set, j) => j !== i && set.has(scope))), risk_factors: bid.trust!.issues }]))
  };
}
