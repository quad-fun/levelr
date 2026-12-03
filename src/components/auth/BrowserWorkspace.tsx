'use client';
import Link from 'next/link';
import { useAuth, UserButton } from '@clerk/nextjs';
import { useEffect, useRef, useState } from 'react';
import { lockBrowserStorage, unlockBrowserStorage } from '@/lib/browser-storage';
import LegacyHistoryNotice from './LegacyHistoryNotice';

export default function BrowserWorkspace({ children }: { children: React.ReactNode }) {
  const { isLoaded, userId } = useAuth();
  const previousUser = useRef<string | null>(null);
  const [unlockedFor, setUnlockedFor] = useState<string | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!isLoaded) return;
    // Discard pending callbacks and in-memory records when switching accounts.
    if (previousUser.current && previousUser.current !== userId) {
      lockBrowserStorage();
      window.location.replace('/analyze');
      return;
    }
    previousUser.current = userId ?? null;
    if (!userId) { lockBrowserStorage(); return; }
    const controller = new AbortController();
    fetch('/api/storage/key', { method: 'POST', cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Unable to unlock workspace');
        const { key } = await response.json();
        if (controller.signal.aborted) return;
        unlockBrowserStorage(userId, key);
        setUnlockedFor(userId);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => { controller.abort(); lockBrowserStorage(); };
  }, [isLoaded, userId]);
  if (error) return <main className="p-12 text-center"><h1 className="text-xl font-semibold">Your workspace could not be unlocked</h1><p className="mt-3">Your saved data has not been changed. Please reload and try again.</p><button className="mt-6 rounded bg-blue-600 px-4 py-2 text-white" onClick={() => window.location.reload()}>Try again</button></main>;
  if (!userId || unlockedFor !== userId) return <main className="p-12 text-center">Unlocking your workspace…</main>;
  return <><div className="flex items-center justify-between border-b bg-white px-6 py-3"><span className="text-sm text-gray-600">History saved on this device · encrypted for your account</span><div className="flex items-center gap-4"><Link href="/pricing" className="text-sm text-blue-700 underline">Plan & billing</Link><UserButton /></div></div><LegacyHistoryNotice /><div key={userId}>{children}</div></>;
}
