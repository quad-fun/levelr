import { NextRequest } from 'next/server';
import type { ProcessedDocument } from '@/lib/document-processor';
import { analyzeUploadedDocument } from '@/lib/document-route';

export const maxDuration = 300;
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  return analyzeUploadedDocument(request, analyzeDocumentDirectly);
}

async function analyzeDocumentDirectly(processedDoc: ProcessedDocument) {
  // Import the enhanced prompt from claude.ts to ensure consistency
  const { analyzeDocumentWithClaude } = await import('@/lib/claude');

  // Use the enhanced analysis function that includes detailed_summary generation
  return await analyzeDocumentWithClaude(processedDoc);
}