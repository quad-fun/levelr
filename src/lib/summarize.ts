import type { AnalysisResult } from '@/types/analysis';
import { effectiveItems, currencyOf } from './analysis/extraction';
export async function generateDetailedSummary({ analysis, maxChars = 12000 }: { analysis: AnalysisResult; maxChars?: number; _sections?: string[] }): Promise<string> {
  const lines = [
    `# ${analysis.contractor_name}`, `Total: ${analysis.total_amount} ${currencyOf(analysis)}`, `Review status: ${analysis.trust?.status ?? 'legacy/unreviewed'}`,
    '## Stated scope', ...effectiveItems(analysis).map(item => `- ${item.description}: ${item.amount ?? 'Not stated'}; included: ${item.included_in_total}. Source: ${item.source.quote}`),
    '## Exclusions', ...(analysis.exclusions ?? []).map(item => `- ${item}`), '## Assumptions', ...(analysis.assumptions ?? []).map(item => `- ${item}`),
    '## Review notes', analysis.trust?.reviewNotes ?? 'Not reviewed.', '## Remaining warnings', ...(analysis.trust?.issues ?? []).map(item => `- ${item}`),
  ];
  return lines.join('\n').slice(0, Math.min(Math.max(maxChars, 100), 20000));
}
