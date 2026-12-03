import { z } from 'zod';
import type { AnalysisResult } from '@/types/analysis';
import { cents, effectiveItems, type AnalysisTrust } from './extraction';
export type Services = NonNullable<AnalysisTrust['services']>;
const schema = z.strictObject({
  selectedOptions: z.array(z.number().int().nonnegative()).max(500),
  custom: z.array(z.strictObject({ id: z.string().min(1).max(100), description: z.string().trim().min(1).max(600), amount: z.number().finite().nullable(), selected: z.boolean() })).max(100),
});
export function serviceRows(bid: AnalysisResult) {
  const services = schema.parse(bid.trust?.services ?? { selectedOptions: [], custom: [] });
  const items = effectiveItems(bid);
  if (new Set(services.selectedOptions).size !== services.selectedOptions.length || new Set(services.custom.map(s => s.id)).size !== services.custom.length) throw new Error('Duplicate service selections are not allowed.');
  for (const index of services.selectedOptions) {
    const item = items[index];
    if (!item || item.is_subtotal || item.included_in_total !== 'no' || item.amount === null) throw new Error('Selected options need a confirmed price and must be excluded from the base total.');
  }
  return [
    ...items.flatMap((item, index) => item.included_in_total === 'no' && !item.is_subtotal ? [{ description: item.description, amount: item.amount === null ? null : cents(item.amount) / 100, selected: services.selectedOptions.includes(index), kind: 'Bid option' as const, source: item.source, index }] : []),
    ...services.custom.map(item => ({ ...item, amount: item.amount === null ? null : cents(item.amount) / 100, kind: 'Custom service' as const, source: null, index: null })),
  ];
}
export function bidPricing(bid: AnalysisResult) {
  if (!Number.isFinite(bid.total_amount) || !Number.isSafeInteger(cents(bid.total_amount))) throw new Error('Invalid base total.');
  const rows = serviceRows(bid);
  const sum = (kind: string) => rows.filter(row => row.selected && row.kind === kind).reduce((total, row) => {
    if (row.amount === null || !Number.isSafeInteger(cents(row.amount))) throw new Error('Selected services need a valid price.');
    return total + cents(row.amount);
  }, 0);
  const options = sum('Bid option'); const custom = sum('Custom service');
  const adjusted = cents(bid.total_amount) + options + custom;
  if (!Number.isSafeInteger(adjusted) || adjusted < 0) throw new Error('Adjusted total must be a valid nonnegative amount.');
  return { base: cents(bid.total_amount) / 100, options: options / 100, custom: custom / 100, adjusted: adjusted / 100 };
}
export function applyServices(bid: AnalysisResult, services: Services): AnalysisResult {
  if (!bid.trust) throw new Error('Review the bid before adding services.');
  const next = { ...bid, trust: { ...bid.trust, services: schema.parse(services) } };
  bidPricing(next);
  return next;
}
