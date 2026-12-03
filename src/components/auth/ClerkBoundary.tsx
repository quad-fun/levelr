import { ClerkProvider } from '@clerk/nextjs';
export default function ClerkBoundary({ children }: { children: React.ReactNode }) {
  return <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up" signInFallbackRedirectUrl="/analyze" signUpFallbackRedirectUrl="/analyze" afterSignOutUrl="/">{children}</ClerkProvider>;
}
