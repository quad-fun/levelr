import { authorizeRequest } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { compareReviewedBids } from '@/lib/analysis/compare-bids';
export async function POST(request: NextRequest) {
  const user = await authorizeRequest(request); if (typeof user !== 'string') return user;
  return NextResponse.json({ error: 'History stays in your browser. Send reviewed analysis objects to this endpoint with PUT.' }, { status: 400 });
}
export async function PUT(request: NextRequest) {
  const user = await authorizeRequest(request); if (typeof user !== 'string') return user;
  try {
    const { analyses } = await request.json();
    if (!Array.isArray(analyses)) return NextResponse.json({ error: 'Reviewed analyses are required' }, { status: 400 });
    return NextResponse.json({ analysis: compareReviewedBids(analyses) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ error: 'Use two to five reviewed bids with matching currency and discipline.' }, { status: 400 }); }
}
