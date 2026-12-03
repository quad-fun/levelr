'use client';
import WorkspaceBackup from '@/components/workspace/WorkspaceBackup';
export default function WorkspaceError({ reset }: { reset: () => void }) {
  return <main className="mx-auto max-w-2xl px-6 py-16"><h1 className="text-xl font-semibold">We couldn’t open this workspace</h1><p className="mt-3 text-gray-600">Your saved history has not been deleted. Try again, or restore a known-good encrypted backup. Contact support before clearing this browser’s site data.</p><button className="my-6 rounded bg-blue-600 px-4 py-2 text-white" onClick={reset}>Try again</button><WorkspaceBackup onRestore={reset} /></main>;
}
