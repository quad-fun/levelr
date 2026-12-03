import { NextRequest, NextResponse } from 'next/server';
import { AnalysisServiceError } from './ai/errors';
import { ownedUploadPath } from './upload-policy';
import type { ProcessedDocument } from './document-processor';

type DocumentRouteDependencies = {
  authorize: (request: NextRequest) => Promise<string | NextResponse>;
  read: (doc: ProcessedDocument, userId: string) => Promise<ProcessedDocument>;
  remove: (pathname: string, userId: string) => Promise<void>;
  isConfigured: () => boolean;
};

export async function runDocumentAnalysis(
  request: NextRequest,
  analyze: (doc: ProcessedDocument, context: { userId: string; signal: AbortSignal }) => Promise<unknown>,
  dependencies: DocumentRouteDependencies,
) {
  const userId = await dependencies.authorize(request);
  if (typeof userId !== 'string') return userId;
  let pathname: string | null = null;
  try {
    // Large files go directly to private Blob; this endpoint only receives
    // small inline documents or a user-owned pathname.
    const body = await readSmallJson(request);
    const doc = body.processedDoc as ProcessedDocument | undefined;
    if (!doc || typeof doc.content !== 'string' || !doc.content ||
        typeof doc.fileName !== 'string' || doc.fileName.length > 255 ||
        !['pdf', 'image', 'excel', 'text'].includes(doc.fileType)) {
      return NextResponse.json({ error: 'A supported processed document is required' }, { status: 400 });
    }
    if (doc.useBlobStorage) {
      try { pathname = ownedUploadPath(doc.content, userId); }
      catch { return NextResponse.json({ error: 'Upload access denied' }, { status: 403 }); }
    }
    const resolved = pathname ? await dependencies.read(doc, userId) : doc;
    if (!dependencies.isConfigured()) return NextResponse.json({ error: 'Analysis is not configured' }, { status: 503 });
    return NextResponse.json({ analysis: await analyze(resolved, { userId, signal: request.signal }) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Document analysis failed:', error instanceof Error ? error.name : 'Unknown error');
    if (error instanceof AnalysisServiceError) return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: { 'Cache-Control': 'no-store', ...(error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : {}) } });
    const status = error instanceof RangeError ? 413 : error instanceof SyntaxError ? 400 : 502;
    return NextResponse.json({ error: status === 413 ? 'Document request is too large. Upload the file again.' : status === 400 ? 'Invalid document request' : 'Analysis failed. Please upload your document again and retry.' }, { status });
  } finally {
    // Runs for successful analysis, upstream failure and early returns.
    if (pathname) {
      try { await dependencies.remove(pathname, userId); }
      catch { console.error('Temporary upload cleanup failed; Blob expiry will remove it.'); }
    }
  }
}

async function readSmallJson(request: NextRequest): Promise<{ processedDoc?: unknown }> {
  const limit = 4 * 1024 * 1024;
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError('Missing body');
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); throw new RangeError('Body limit exceeded'); }
    chunks.push(value);
  }
  const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new SyntaxError('Invalid document body');
  return body;
}
