'use client';
import { useState } from 'react';
import { PROJECT_PACK } from '@/lib/billing/plan';
import { useRouter } from 'next/navigation';
export default function BillingButtons() {
  const router = useRouter();
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function open(path: string) {
    setBusy(true); setError('');
    try {
      const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(path.endsWith('/checkout') ? { plan: 'project' } : {}) });
      if (response.status === 401) { router.push('/sign-in?redirect_url=%2Fpricing'); return; }
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Billing is unavailable.');
      const url = new URL(body.url);
      if (url.protocol !== 'https:' || !['checkout.stripe.com', 'billing.stripe.com'].includes(url.hostname)) throw new Error('Unexpected checkout destination.');
      window.location.assign(url.href);
    } catch (e) { setError(e instanceof Error ? e.message : 'Billing is unavailable.'); setBusy(false); }
  }
  return <div><button disabled={busy} onClick={() => open('/api/stripe/checkout')} className="w-full rounded-lg bg-blue-700 px-5 py-3.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-50">{busy ? 'Opening secure billing…' : `Buy ${PROJECT_PACK.extractions} bids · $${PROJECT_PACK.price} once`}</button><button disabled={busy} onClick={() => open('/api/stripe/portal')} className="mt-4 w-full text-sm font-medium text-blue-700 underline underline-offset-4">Purchases & existing subscriptions</button>{error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}</div>;
}
