import 'server-only';
import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';

export async function authorizeRequest(request?: NextRequest): Promise<string | NextResponse> {
  if (request && !['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    const origin = request.headers.get('origin');
    if (origin && origin !== request.nextUrl.origin) {
      return NextResponse.json({ error: 'Request origin is not allowed' }, { status: 403 });
    }
  }
  const { userId } = await auth({ acceptsToken: 'session_token' });
  return userId || NextResponse.json({ error: 'Sign in to continue' }, { status: 401 });
}
