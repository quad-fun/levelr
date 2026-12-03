import { z } from 'zod';
import type { AnalysisResult } from '@/types/analysis';
export const sourceSchema = z.strictObject({ quote: z.string().max(2000), page: z.number().int().positive().nullable(), sheet: z.string().max(200).nullable(), cell: z.string().max(40).nullable() });
export const extractionSchema = z.strictObject({
  contractor_name: z.string().max(300).nullable(), project_name: z.string().max(300).nullable(),
  total_amount: z.number().finite().nonnegative().nullable(), currency: z.string().max(10).nullable(),
  total_source: sourceSchema.nullable(),
  line_items: z.array(z.strictObject({ description: z.string().max(600), amount: z.number().finite().nullable(), category_code: z.string().max(80).nullable(), included_in_total: z.enum(['yes', 'no', 'unknown']), is_subtotal: z.boolean(), source: sourceSchema })),
  exclusions: z.array(z.strictObject({ text: z.string().max(1000), source: sourceSchema })),
  assumptions: z.array(z.strictObject({ text: z.string().max(1000), source: sourceSchema })),
  document_quality: z.enum(['professional_typed', 'scanned', 'handwritten']),
  uncertainties: z.array(z.string().max(1000)),
  review_flags: z.array(z.strictObject({ title: z.string().max(200), level: z.enum(['Clarify', 'Scope gap', 'Note']), observation: z.string().max(1000), question: z.string().max(600), source: sourceSchema })).max(50).default([]),
});
export type Extraction = z.infer<typeof extractionSchema>;
export type SourceEvidence = z.infer<typeof sourceSchema> & { textMatch: boolean | null };
export type AnalysisTrust = {
  version: 1; status: 'needs_review' | 'reviewed'; model: string; sourceFile: string; sourceHash?: string;
  extraction: Extraction; issues: string[]; extractedTotal: number; difference: number | null;
  reviewedAt?: string; reviewNotes?: string; correctedTotal?: number; reviewedContractor?: string; reviewedCurrency?: string; reviewedItems?: Extraction['line_items'];
  services?: { selectedOptions: number[]; custom: { id: string; description: string; amount: number | null; selected: boolean }[] };
};
export function cents(value: number) { return Math.round((value + Number.EPSILON) * 100); }
export function sourceMatches(source: z.infer<typeof sourceSchema>, text?: string): boolean | null {
  if (!text) return null;
  const normalize = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  return source.quote.trim().length > 0 && normalize(text).includes(normalize(source.quote));
}
export function normalizeExtraction(value: unknown, discipline: AnalysisResult['discipline'], fileName: string, model: string, sourceText?: string): AnalysisResult {
  const extraction = extractionSchema.parse(value);
  if (extraction.line_items.length > 500 || extraction.exclusions.length > 100 || extraction.assumptions.length > 100) throw new Error('Extraction contains too many items');
  const issues = [...extraction.uncertainties, ...extraction.review_flags.filter(flag => flag.level !== 'Note').map(flag => `${flag.title}: ${flag.observation}`)];
  if (!extraction.contractor_name) issues.push('Contractor name was not found.');
  if (extraction.total_amount === null) issues.push('A stated bid total was not found.');
  if (!extraction.currency) issues.push('Currency was not stated.');
  const included = extraction.line_items.filter(item => item.included_in_total === 'yes' && !item.is_subtotal);
  const extractedCents = included.reduce((sum, item) => sum + (item.amount === null ? 0 : cents(item.amount)), 0);
  const difference = extraction.total_amount === null ? null : (cents(extraction.total_amount) - extractedCents) / 100;
  if (difference !== null && Math.abs(difference) > 0.01) issues.push(`The included line items differ from the stated total by ${difference.toFixed(2)}. Review inclusions, subtotals and allowances.`);
  if (extraction.line_items.some(item => item.amount === null)) issues.push('Some scope items have no stated price. They were not assigned an estimated amount.');
  if (extraction.line_items.some(item => item.included_in_total === 'unknown')) issues.push('Some items have unclear inclusion in the bid total.');
  const sources = [...extraction.review_flags.map(flag => flag.source), ...extraction.line_items.map(item => item.source), ...extraction.exclusions.map(item => item.source), ...extraction.assumptions.map(item => item.source), ...(extraction.total_source ? [extraction.total_source] : [])];
  if (!sources.length || sources.some(source => !source.quote.trim())) issues.push('Some extracted facts have no source quotation.');
  if (sourceText && sources.some(source => sourceMatches(source, sourceText) === false)) issues.push('Some source quotations could not be matched to the uploaded text.');
  if (!sourceText) issues.push('PDF/image source quotations need visual confirmation against the original document.');
  if (extraction.document_quality !== 'professional_typed') issues.push('Scanned or handwritten content needs extra review.');
  const csi_divisions: AnalysisResult['csi_divisions'] = {};
  const aia_phases: NonNullable<AnalysisResult['aia_phases']> = {};
  const technical_systems: NonNullable<AnalysisResult['technical_systems']> = {};
  for (const item of included) {
    if (item.amount === null || !item.category_code) continue;
    if (discipline === 'construction' && /^(0[1-9]|1[0-4]|2[1-8]|3[1-5]|4[0-8])$/.test(item.category_code)) {
      const group = csi_divisions[item.category_code] ?? { cost: 0, items: [], sub_items: [] };
      group.cost = (cents(group.cost) + cents(item.amount)) / 100;
      group.items.push(item.description); group.sub_items!.push({ description: item.description, cost: item.amount }); csi_divisions[item.category_code] = group;
    } else if (discipline === 'design') {
      const group = aia_phases[item.category_code] ?? { phase_name: item.category_code, fee_amount: 0, percentage_of_total: 0, deliverables: [] };
      group.fee_amount = (cents(group.fee_amount) + cents(item.amount)) / 100;
      group.deliverables.push({ description: item.description }); aia_phases[item.category_code] = group;
    } else if (discipline === 'trade') {
      const group = technical_systems[item.category_code] ?? { system_name: item.category_code, category: 'unknown' as const, total_cost: 0, specifications: [], testing_requirements: [] };
      group.total_cost = (cents(group.total_cost) + cents(item.amount)) / 100; technical_systems[item.category_code] = group;
    }
  }
  return {
    contractor_name: extraction.contractor_name || 'Contractor not stated', total_amount: extraction.total_amount ?? 0,
    project_name: extraction.project_name ?? undefined, discipline, csi_divisions,
    ...(discipline === 'design' ? { aia_phases } : {}), ...(discipline === 'trade' ? { technical_systems } : {}),
    exclusions: extraction.exclusions.map(item => item.text), assumptions: extraction.assumptions.map(item => item.text), document_quality: extraction.document_quality,
    trust: { version: 1, status: 'needs_review', model, sourceFile: fileName, extraction, issues: [...new Set(issues)], extractedTotal: extractedCents / 100, difference },
  };
}
export function effectiveItems(result: AnalysisResult) { return result.trust?.reviewedItems ?? result.trust?.extraction.line_items ?? []; }
export function currencyOf(result: AnalysisResult) { return result.trust?.reviewedCurrency ?? result.trust?.extraction.currency ?? ''; }
export function reviewAnalysis(result: AnalysisResult, contractor: string, total: number, notes: string, currency = result.trust?.extraction.currency ?? '', items = effectiveItems(result)): AnalysisResult {
  if (!result.trust || !contractor.trim() || !Number.isFinite(total) || total < 0 || !/^[A-Z]{3}$/.test(currency)) throw new Error('A contractor, valid total and three-letter currency are required.');
  const changed = total !== result.trust.extraction.total_amount || contractor.trim() !== result.trust.extraction.contractor_name || currency !== result.trust.extraction.currency || JSON.stringify(items) !== JSON.stringify(result.trust.extraction.line_items);
  if ((result.trust.issues.length || changed) && !notes.trim()) throw new Error('Record how you resolved the review warnings or corrected the extracted facts.');
  const reviewed = normalizeExtraction({ ...result.trust.extraction, contractor_name: contractor.trim(), total_amount: total, currency, line_items: items }, result.discipline, result.trust.sourceFile, result.trust.model);
  return { ...reviewed, trust: { ...result.trust, status: 'reviewed', issues: [...new Set([...reviewed.trust!.issues.filter(issue => !issue.startsWith('PDF/image') || result.trust!.issues.includes(issue)), ...result.trust.issues.filter(issue => issue.includes('could not be matched'))])], extractedTotal: reviewed.trust!.extractedTotal, difference: reviewed.trust!.difference, reviewedAt: new Date().toISOString(), reviewNotes: notes, correctedTotal: total, reviewedContractor: contractor.trim(), reviewedCurrency: currency, reviewedItems: items } };
}
export function isReviewed(result: AnalysisResult) { return result.trust?.status === 'reviewed'; }
