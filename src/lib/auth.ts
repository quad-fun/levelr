import 'server-only';
import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';

export async function authorizeRequest(request?: NextRequest): Promise<string | NextResponse> {
  if (process.env.VERCEL_ENV === 'production' && (!process.env.CLERK_SECRET_KEY?.startsWith('sk_live_') || !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith('pk_live_'))) return NextResponse.json({ error: 'Production sign-in is not configured' }, { status: 503 });
  if (request && !['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    const origin = request.headers.get('origin');
    if (origin && origin !== request.nextUrl.origin) {
      return NextResponse.json({ error: 'Request origin is not allowed' }, { status: 403 });
    }
  }
  const { userId } = await auth({ acceptsToken: 'session_token' });
  return userId || NextResponse.json({ error: 'Sign in to continue' }, { status: 401 });
}
