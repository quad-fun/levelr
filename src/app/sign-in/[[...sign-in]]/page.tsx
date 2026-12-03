import { SignIn } from '@clerk/nextjs';
import ClerkBoundary from '@/components/auth/ClerkBoundary';
export default function SignInPage() {
  return <ClerkBoundary><main className="min-h-screen flex flex-col items-center justify-center gap-6 bg-gray-50 px-4 py-12">
    <div className="text-center"><h1 className="text-3xl font-semibold text-gray-900">Levelr</h1><p className="mt-2 text-gray-600">Sign in to your bid analysis workspace.</p></div>
    <SignIn routing="path" path="/sign-in" fallbackRedirectUrl="/analyze" signUpUrl="/sign-up" />
    <p className="max-w-sm text-center text-sm text-gray-500">Saved analyses and projects stay encrypted on this device. AI analysis sends document content to our processing service.</p>
  </main></ClerkBoundary>;
}
