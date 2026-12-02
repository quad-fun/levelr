import { createHmac } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeRequest } from '@/lib/auth';
export async function POST(request: NextRequest) {
  const userId = await authorizeRequest(request);
  if (typeof userId !== 'string') return userId;
  const secret = process.env.STORAGE_ENCRYPTION_SECRET;
  if (!secret || secret.length < 64) return NextResponse.json({ error: 'Storage is not configured' }, { status: 503 });
  const key = createHmac('sha256', secret).update(`levelr-browser-storage-v1:${userId}`).digest('hex');
  return NextResponse.json({ key }, { headers: { 'Cache-Control': 'no-store', 'Pragma': 'no-cache' } });
}
