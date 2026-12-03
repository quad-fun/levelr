import { NextResponse } from 'next/server';
import { clerkMiddleware } from '@clerk/nextjs/server';

// Authorization lives beside resources, so middleware bypasses fail closed.
export default clerkMiddleware(() => {
  if (process.env.VERCEL_ENV === 'production' && (!process.env.CLERK_SECRET_KEY?.startsWith('sk_live_') || !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith('pk_live_'))) return new NextResponse('Production sign-in requires live Clerk configuration. Please contact the operator.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
}, { signInUrl: '/sign-in' });
export const config = {
  matcher: ['/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|map)).*)', '/(api|trpc)(.*)'],
};
