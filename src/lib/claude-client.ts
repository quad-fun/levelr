import type { AnalysisResult } from '@/types/analysis';
import type { ProcessedDocument } from './document-processor';
export async function analyzeDocument(processedDoc: ProcessedDocument, discipline: AnalysisResult['discipline'] = 'construction', signal?: AbortSignal): Promise<AnalysisResult> {
  const path = discipline === 'construction' ? '/api/claude' : `/api/claude/${discipline}`;
  const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ processedDoc }), signal });
  if (!response.ok) {
    const error = await response.json();
    const retry = response.headers.get('retry-after');
    throw new Error((error.error || 'Analysis failed.') + (retry ? ` Retry after ${retry} seconds.` : ''));
  }
  return (await response.json()).analysis;
}
