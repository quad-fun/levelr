import { auth } from '@clerk/nextjs/server';
import BrowserWorkspace from '@/components/auth/BrowserWorkspace';
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  await auth.protect();
  return <BrowserWorkspace>{children}</BrowserWorkspace>;
}
