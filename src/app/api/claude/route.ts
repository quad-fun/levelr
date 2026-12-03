import { NextRequest } from 'next/server';
import { analyzeUploadedDocument } from '@/lib/document-route';
import { extractProposal } from '@/lib/ai/extract-proposal';
export const maxDuration = 150;
export const runtime = 'nodejs';
export async function POST(request: NextRequest) {
  return analyzeUploadedDocument(request, (doc, context) => extractProposal(doc, 'construction', context));
}
