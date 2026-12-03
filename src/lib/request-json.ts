import { AnalysisServiceError } from './ai/errors';
export async function readRequestJson<T = Record<string, unknown>>(request: Request, limit = 262144): Promise<T> {
  const reader = request.body?.getReader();
  if (!reader) throw new AnalysisServiceError('INVALID_INPUT', 'A JSON request body is required.', 400);
  const chunks: Uint8Array[] = []; let bytes = 0;
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    bytes += value.byteLength;
    if (bytes > limit) { await reader.cancel(); throw new AnalysisServiceError('INPUT_TOO_LARGE', 'This request is too large. Reduce the input and retry.', 413); }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) as T; }
  catch { throw new AnalysisServiceError('INVALID_INPUT', 'The request body must be valid JSON.', 400); }
}
