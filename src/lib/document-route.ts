import 'server-only';
import type { NextRequest } from 'next/server';
import type { ProcessedDocument } from './document-processor';
import { authorizeRequest } from './auth';
import { deleteUpload, readUpload } from './private-uploads';
import { runDocumentAnalysis } from './document-route-core';

export function analyzeUploadedDocument(request: NextRequest, analyze: (doc: ProcessedDocument, context: { userId: string; signal: AbortSignal }) => Promise<unknown>) {
  return runDocumentAnalysis(request, analyze, {
    authorize: authorizeRequest,
    read: readUpload,
    remove: deleteUpload,
    isConfigured: () => Boolean(process.env.CLAUDE_API_KEY),
  });
}
