import { authorizeRequest } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { generateDetailedSummary } from '@/lib/summarize';
import { isReviewed } from '@/lib/analysis/extraction';
export async function POST(request: NextRequest) {
  const user = await authorizeRequest(request); if (typeof user !== 'string') return user;
  try {
    const { analysis } = await request.json();
    if (!analysis || !isReviewed(analysis)) return NextResponse.json({ error: 'Review the source facts before generating a summary.' }, { status: 409 });
    const markdown = await generateDetailedSummary({ analysis });
    return NextResponse.json({ markdown, stats: { chars: markdown.length, sections_emitted: 5, processing_time_ms: 0 } }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ error: 'Invalid analysis data' }, { status: 400 }); }
}
