'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
type Usage = { mode?: 'pilot' | 'paid'; used?: number; limit?: number; renewsAt?: number; error?: string };
export default function BillingUsage({ refreshKey }: { refreshKey: number }) {
  const [usage, setUsage] = useState<Usage | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/billing', { cache: 'no-store', signal: controller.signal }).then(async response => {
      const body = await response.json();
      if (!controller.signal.aborted) setUsage(response.ok ? body : { error: body.error || 'Usage is temporarily unavailable.' });
    }).catch(() => { if (!controller.signal.aborted) setUsage({ error: 'Usage is temporarily unavailable.' }); });
    return () => controller.abort();
  }, [refreshKey]);
  if (!usage) return <p className="text-sm text-slate-500">Checking plan usage…</p>;
  return <aside className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"><p>{usage.error || (usage.mode === 'pilot' ? 'Pilot access · daily service limits apply. No payment is taken.' : `${usage.used} of ${usage.limit} extraction attempts used · renews ${new Date(usage.renewsAt! * 1000).toLocaleDateString()}`)}</p><Link href="/pricing" className="font-medium text-blue-700 underline">Plan & billing</Link></aside>;
}
