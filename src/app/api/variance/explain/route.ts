import { readRequestJson } from '@/lib/request-json';
import { authorizeRequest } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { callClaude } from '@/lib/ai/client';
import { AnalysisServiceError } from '@/lib/ai/errors';
import { generateCacheKey } from '@/lib/varianceExplain';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
const schema = z.strictObject({ short: z.string().max(280), long: z.string().max(800) });
export async function POST(request: NextRequest) {
  const userId = await authorizeRequest(request); if (typeof userId !== 'string') return userId;
  try {
    const { rows, selectedBids } = await readRequestJson<{ rows: Record<string, unknown>[]; selectedBids: string[] }>(request);
    if (!Array.isArray(rows) || !rows.length || rows.length > 30 || !Array.isArray(selectedBids) || selectedBids.length < 2 || selectedBids.length > 5 || selectedBids.some(bid => typeof bid !== 'string')) return NextResponse.json({ error: 'Use 1–30 rows and 2–5 bids.' }, { status: 400 });
    const response = await callClaude({ userId, signal: request.signal }, { operation: 'variance_interpretation', maxTokens: 700, schema: zodOutputFormat(schema).schema, content: 'Explain only what these comparison rows establish. Do not invent causes, omitted scope, market rates or prices. If causal evidence is absent, say the cause is unknown and provide a clarification question. This is an unverified interpretation, not a finding. DATA: ' + JSON.stringify({ rows, selectedBids }) });
    return NextResponse.json({ ...schema.parse(JSON.parse(response.text)), key: generateCacheKey({ rows, selectedBids }), at: new Date().toISOString(), model: response.model, evidenceStatus: 'unverified_interpretation' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof AnalysisServiceError) return NextResponse.json({ error: error.message }, { status: error.status, headers: error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : {} });
    return NextResponse.json({ error: 'Could not produce a validated interpretation.' }, { status: 422 });
  }
}
export async function GET() {
  const userId = await authorizeRequest(); if (typeof userId !== 'string') return userId;
  return NextResponse.json({ cache: { location: 'encrypted browser workspace' } }, { headers: { 'Cache-Control': 'no-store' } });
}
