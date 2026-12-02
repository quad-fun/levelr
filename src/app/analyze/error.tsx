'use client';
export default function WorkspaceError({ reset }: { reset: () => void }) {
  return <main className="mx-auto max-w-lg px-6 py-16 text-center"><h1 className="text-xl font-semibold">We couldn’t open this workspace</h1><p className="mt-3 text-gray-600">Your saved history has not been deleted. If the problem persists, contact support before clearing this browser’s site data.</p><button className="mt-6 rounded bg-blue-600 px-4 py-2 text-white" onClick={reset}>Try again</button></main>;
}
