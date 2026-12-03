'use client';
import { useState } from 'react';
import { decryptBackup, encryptBackup, restoreBackup, workspaceSnapshot } from '@/lib/workspace-backup';
export default function WorkspaceBackup({ onRestore }: { onRestore: () => void }) {
  const [password, setPassword] = useState(''); const [status, setStatus] = useState(''); const [busy, setBusy] = useState(false);
  async function exportBackup() {
    setBusy(true); setStatus('');
    try {
      const text = await encryptBackup(workspaceSnapshot(), password);
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = `levelr-backup-${new Date().toISOString().slice(0, 10)}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus('Encrypted backup downloaded. Keep its password separately; it cannot be recovered.'); setPassword('');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Backup failed.'); }
    finally { setBusy(false); }
  }
  async function importBackup(file: File) {
    setBusy(true); setStatus('');
    try {
      if (file.size > 20000000) throw new Error('Backup exceeds the size limit.');
      const records = await decryptBackup(await file.text(), password);
      if (!confirm(`Replace this account’s local workspace with ${Object.keys(records).length} backup records? Export your current workspace first if you need to keep it.`)) return;
      restoreBackup(records); setStatus('Workspace restored.'); setPassword(''); onRestore();
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Restore failed. Existing records were kept.'); }
    finally { setBusy(false); }
  }
  return <section className="rounded-2xl border bg-white p-6"><h2 className="text-xl font-semibold">Back up this device</h2><p className="mt-2 text-sm text-slate-600">History stays in this browser. Download a restorable encrypted backup before clearing site data or changing devices. Nothing is deleted automatically.</p><label className="mt-5 block text-sm font-medium">Backup password (12–200 characters)<input type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} className="mt-1 block w-full rounded-lg border p-3" /></label><div className="mt-4 flex flex-wrap gap-3"><button disabled={busy} onClick={exportBackup} className="rounded-lg bg-blue-700 px-4 py-2 text-white disabled:opacity-50">Download encrypted backup</button><label className="cursor-pointer rounded-lg border px-4 py-2">Restore backup<input type="file" accept=".json,application/json" disabled={busy} className="sr-only" onChange={event => { const file = event.target.files?.[0]; if (file) void importBackup(file); event.target.value = ''; }} /></label></div>{status && <p role="status" className="mt-4 text-sm">{status}</p>}</section>;
}
