import Link from 'next/link';
import { SignUp } from '@clerk/nextjs';
import ClerkBoundary from '@/components/auth/ClerkBoundary';
export default function SignUpPage() {
  return <ClerkBoundary><main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-slate-50 px-4 py-12 text-slate-900"><Link href="/" className="text-2xl font-bold">levelr.</Link><div className="text-center"><h1 className="text-3xl font-semibold">Your next comparison starts here.</h1><p className="mt-3 max-w-md leading-7 text-slate-600">Create an account to review your own bids. No payment is taken during sign-up.</p></div><SignUp routing="path" path="/sign-up" signInUrl="/sign-in" fallbackRedirectUrl="/analyze" /><p className="max-w-md text-center text-sm leading-6 text-slate-500">History stays encrypted on this device. AI extraction sends document content to our processing service.</p><Link href="/demo" className="text-sm text-blue-700 underline">Explore the sample first</Link></main></ClerkBoundary>;
}
