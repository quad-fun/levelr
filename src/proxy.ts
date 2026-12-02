import { clerkMiddleware } from '@clerk/nextjs/server';

// Authorization lives beside resources, so middleware bypasses fail closed.
export default clerkMiddleware({ signInUrl: '/sign-in' });
export const config = {
  matcher: ['/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|map)).*)', '/(api|trpc)(.*)'],
};
