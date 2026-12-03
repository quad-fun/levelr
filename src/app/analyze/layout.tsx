import { auth } from '@clerk/nextjs/server';
import BrowserWorkspace from '@/components/auth/BrowserWorkspace';
import ClerkBoundary from '@/components/auth/ClerkBoundary';
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  await auth.protect();
  return <ClerkBoundary><BrowserWorkspace>{children}</BrowserWorkspace></ClerkBoundary>;
}
