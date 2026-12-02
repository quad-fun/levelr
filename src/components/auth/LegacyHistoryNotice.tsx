'use client';
import { useState } from 'react';
import { legacyHistoryKeys, importLegacyHistory } from '@/lib/browser-storage';

export default function LegacyHistoryNotice() {
  const [count] = useState(() => legacyHistoryKeys().length);
  const [error, setError] = useState('');
  if (!count) return null;
  return <aside className="border-b border-amber-200 bg-amber-50 px-6 py-4 text-sm text-gray-800">
    <p>Older, unencrypted Levelr history exists on this device. It has not been assigned to your account.</p>
    <button className="mt-2 font-semibold text-blue-700 underline" onClick={() => {
      if (!window.confirm('Only import if this older history belongs to you. Encrypt it for your current account and remove the old unencrypted copies?')) return;
      try { importLegacyHistory(); window.location.reload(); }
      catch (err) { setError(err instanceof Error ? err.message : 'Import failed. Original records have been kept.'); }
    }}>Import my older history into this account</button>
    {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
  </aside>;
}
