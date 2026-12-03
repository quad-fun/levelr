'use client';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import { analyzeDocument } from '@/lib/claude-client';
import { prepareUpload } from '@/lib/prepare-upload';
import { getAllAnalyses, saveAnalysis, updateSavedAnalysis, deleteAnalysis, type SavedAnalysis } from '@/lib/storage';
import { browserStorage } from '@/lib/browser-storage';
import { currencyOf, isReviewed } from '@/lib/analysis/extraction';
import { compareReviewedBids } from '@/lib/analysis/compare-bids';
import { clarificationQuestions, exportReviewedBids } from '@/lib/analysis/reviewed-exports';
import { sampleProposals } from '@/lib/sample-proposals';
import type { AnalysisResult } from '@/types/analysis';
import { bidPricing } from '@/lib/analysis/services';
import ReviewBid from './ReviewBid';
import BillingUsage from './BillingUsage';
import WorkspaceBackup from './WorkspaceBackup';
import dynamic from 'next/dynamic';
const RFPBuilder = dynamic(() => import('@/components/rfp/RFPBuilder'));
const ReviewedBidComparison = dynamic(() => import('./ReviewedBidComparison').then(module => module.ReviewedBidComparison));
const ProjectManager = dynamic(() => import('@/components/ecosystem/ProjectManager'));
type Job = { id: string; file: File; status: 'queued' | 'preparing' | 'extracting' | 'saved' | 'error' | 'cancelled'; error?: string };
async function fileHash(file: File) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].map(byte => byte.toString(16).padStart(2, '0')).join(''); }
export default function ComparisonWorkspace() {
  const { userId } = useAuth();
  const [bids, setBids] = useState<SavedAnalysis[]>(() => getAllAnalyses());
  const [tab, setTab] = useState<'compare' | 'backups' | 'tools'>('compare');
  const [tool, setTool] = useState<'rfp' | 'projects' | null>(null);
  const [name, setName] = useState(() => { const stored = browserStorage.getItem('workspace_comparison_name'); return stored ? JSON.parse(stored) as string : ''; });
  const [discipline, setDiscipline] = useState<AnalysisResult['discipline']>('construction');
  const [jobs, setJobs] = useState<Job[]>([]); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [selected, setSelected] = useState<string[]>([]); const [reviewing, setReviewing] = useState<string | null>(null); const [exporting, setExporting] = useState(false);
  const controller = useRef<AbortController | null>(null); const files = useRef(new Map<string, File>()); const urls = useRef(new Set<string>());
  useEffect(() => () => { controller.current?.abort(); urls.current.forEach(url => URL.revokeObjectURL(url)); }, []);
  const refresh = () => setBids(getAllAnalyses());
  function queueFiles(input: File[]) { setJobs(current => [...current, ...input.slice(0, Math.max(0, 5 - current.length)).map(file => ({ id: crypto.randomUUID(), file, status: 'queued' as const }))]); }
  async function runQueue() {
    if (!userId || busy) return; setBusy(true); setError('');
    const abort = new AbortController(); controller.current = abort;
    for (const job of jobs.filter(job => ['queued', 'error', 'cancelled'].includes(job.status))) {
      if (abort.signal.aborted) break;
      const update = (status: Job['status'], message?: string) => setJobs(current => current.map(item => item.id === job.id ? { ...item, status, error: message } : item));
      try {
        update('preparing');
        const sourceHash = await fileHash(job.file);
        const doc = await prepareUpload(job.file, userId, abort.signal);
        if (abort.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        update('extracting');
        const result = await analyzeDocument(doc, discipline, abort.signal);
        if (abort.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        if (result.trust) result.trust.sourceHash = sourceHash;
        const id = saveAnalysis(result); files.current.set(id, job.file); refresh(); update('saved'); setReviewing(id);
      } catch (e) { update(abort.signal.aborted ? 'cancelled' : 'error', abort.signal.aborted ? 'Cancelled. Retry uploads a fresh copy.' : e instanceof Error ? e.message : 'Analysis failed.'); }
    }
    setBusy(false); controller.current = null;
  }
  const reviewedSelection = bids.filter(bid => selected.includes(bid.id));
  let comparison: ReturnType<typeof compareReviewedBids> | null = null; let comparisonError = '';
  if (reviewedSelection.length >= 2) { try { comparison = compareReviewedBids(reviewedSelection.map(bid => bid.result)); } catch (e) { comparisonError = e instanceof Error ? e.message : 'Comparison unavailable.'; } }
  const active = bids.find(bid => bid.id === reviewing);
  async function exportComparison(format: 'xlsx' | 'pdf', single?: AnalysisResult) {
    setExporting(true); setError('');
    try { await exportReviewedBids(single ? [single] : reviewedSelection.map(bid => bid.result), format, single ? single.contractor_name + ' · bid analysis' : name || 'Reviewed bid comparison'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Export failed.'); }
    finally { setExporting(false); }
  }
  return <main className="min-h-screen bg-slate-50 text-slate-900"><div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold text-blue-700">LEVELR · BID REVIEW</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Compare bids with evidence</h1><p className="mt-2 max-w-2xl text-slate-600">Extract once, check the source, then compare scope and stated prices. You make the procurement decision.</p></div><a href="/docs" className="text-sm text-blue-700 underline">How it works</a></header>
    <nav aria-label="Workspace" className="my-7 flex flex-wrap gap-2 border-b pb-3">{([['compare', 'Review & compare'], ['backups', 'Backups'], ['tools', 'More tools']] as const).map(([id, label]) => <button key={id} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined} className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === id ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}>{label}</button>)}</nav>
    <div className="mb-5"><BillingUsage refreshKey={bids.length + jobs.filter(job => ['saved', 'error', 'cancelled'].includes(job.status)).length} /></div>
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">{error}</p>}
    {tab === 'backups' && <WorkspaceBackup onRestore={() => { refresh(); setSelected([]); setReviewing(null); }} />}
    {tab === 'tools' && <section><p className="mb-4 text-sm text-slate-600">Optional tools use this device’s workspace. AI-generated RFP text is a draft that needs professional review.</p><div className="mb-5 flex gap-3"><button className="rounded-lg border bg-white px-4 py-2" onClick={() => setTool('rfp')}>Draft an RFP</button><button className="rounded-lg border bg-white px-4 py-2" onClick={() => setTool('projects')}>Project tracker</button></div>{tool === 'rfp' && <RFPBuilder />}{tool === 'projects' && <ProjectManager />}</section>}
    {tab === 'compare' && <div className="space-y-6">
      <section className="rounded-2xl border bg-white p-5 md:p-6"><div className="grid gap-4 md:grid-cols-[1fr_240px]"><label className="text-sm font-medium">Comparison name<input placeholder="e.g. Office fit-out · round 1" value={name} onChange={e => setName(e.target.value)} onBlur={() => { try { browserStorage.setItem('workspace_comparison_name', JSON.stringify(name)); } catch { setError('Comparison name could not be saved. Export a backup and free some browser storage.'); } }} className="mt-2 w-full rounded-lg border p-3" /></label><label className="text-sm font-medium">Bid discipline<select disabled={busy} value={discipline} onChange={e => setDiscipline(e.target.value as AnalysisResult['discipline'])} className="mt-2 w-full rounded-lg border p-3"><option value="construction">Construction · CSI</option><option value="design">Design services · AIA</option><option value="trade">Trade services · systems</option></select></label></div>
        <ol className="mt-5 flex flex-wrap gap-5 text-sm text-slate-600"><li>1. Upload bids</li><li>2. Review facts and sources</li><li>3. Compare & export questions</li></ol>
        <label className="mt-5 block cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-7 text-center"><span className="font-medium">Choose up to five bid documents</span><span className="mt-1 block text-sm text-slate-500">PDF, Excel, PNG, JPEG or text. Word files must be exported as PDF.</span><input aria-label="Choose bid documents" disabled={busy} type="file" multiple accept=".pdf,.xlsx,.xls,.png,.jpg,.jpeg,.txt" className="mt-4 max-w-full text-sm" onChange={e => { queueFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }} /></label>
        <div className="mt-4 flex flex-wrap items-center gap-3"><button disabled={busy || !jobs.some(job => ['queued', 'error', 'cancelled'].includes(job.status))} onClick={runQueue} className="rounded-lg bg-blue-700 px-5 py-3 font-medium text-white disabled:opacity-40">{busy ? 'Processing documents…' : 'Extract queued bids'}</button>{busy && <button className="rounded-lg border px-4 py-3" onClick={() => controller.current?.abort()}>Cancel processing</button>}<button disabled={busy} className="text-sm text-blue-700 underline" onClick={() => queueFiles(sampleProposals.map(sample => new File([sample.text], sample.name, { type: 'text/plain' })))}>Try two synthetic sample bids</button>{!busy && jobs.length > 0 && <button className="text-sm underline" onClick={() => setJobs([])}>Clear queue</button>}</div>
        {jobs.length > 0 && <ul aria-live="polite" className="mt-4 space-y-2">{jobs.map(job => <li key={job.id} className="rounded-lg bg-slate-50 p-3 text-sm"><span className="font-medium">{job.file.name}</span> · {job.status === 'saved' ? 'Saved · needs review' : job.status}{job.error && <p className="mt-1 text-red-700">{job.error}</p>}</li>)}</ul>}
        <p className="mt-4 text-xs leading-relaxed text-slate-500">Document content goes to our AI provider. Large files use private temporary storage, removed after processing; interrupted uploads expire within two days. History stays encrypted on this device. Extraction can take up to 90 seconds; limits protect service costs.</p>
      </section>
      <section className="rounded-2xl border bg-white p-5 md:p-6"><div className="flex justify-between"><h2 className="text-xl font-semibold">Saved bids <span className="text-sm font-normal text-slate-500">({bids.length})</span></h2><button onClick={() => setTab('backups')} className="text-sm text-blue-700 underline">Back up history</button></div><p className="mt-2 text-sm text-slate-600">Review before selection. History is kept until you delete it; clearing site data loses it.</p>
        {!bids.length && <p className="py-8 text-center text-slate-500">Your extracted bids will appear here. Start with two documents from the same scope.</p>}
        <div className="mt-4 space-y-3">{bids.map(bid => <article key={bid.id} className="flex flex-wrap items-center gap-4 rounded-xl border p-4"><input aria-label={`Select ${bid.result.contractor_name}`} type="checkbox" disabled={!isReviewed(bid.result) || (selected.length >= 5 && !selected.includes(bid.id))} checked={selected.includes(bid.id)} onChange={e => setSelected(current => e.target.checked ? [...current, bid.id] : current.filter(id => id !== bid.id))} /><div className="min-w-0 flex-1"><h3 className="font-semibold">{bid.result.contractor_name}</h3><p className="truncate text-xs text-slate-500">{bid.result.trust?.sourceFile || 'Older analysis · re-upload source to review'}</p><span className={`mt-2 inline-block rounded-full px-2 py-1 text-xs ${isReviewed(bid.result) ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-800'}`}>{isReviewed(bid.result) ? 'Reviewed by you' : 'Needs review'}</span></div><p className="font-medium tabular-nums">{bid.result.trust?.extraction.total_amount === null && !isReviewed(bid.result) ? 'Total not stated' : bidPricing(bid.result).adjusted.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencyOf(bid.result)}</p><button className="rounded-lg border px-3 py-2 text-sm" onClick={() => setReviewing(bid.id)}>Review source</button>{isReviewed(bid.result) && <button disabled={exporting} onClick={() => exportComparison('xlsx', bid.result)} className="text-sm text-blue-700 underline">Export analysis Excel</button>}<button className="text-sm text-red-700 underline" onClick={() => { if (!confirm('Delete this saved bid from this device? Download a backup first if you need to keep it.')) return; try { deleteAnalysis(bid.id); refresh(); setSelected(current => current.filter(id => id !== bid.id)); if (reviewing === bid.id) setReviewing(null); } catch { setError('The bid could not be deleted.'); } }}>Delete</button></article>)}</div>
      </section>
      {active && <ReviewBid key={active.id} saved={active} onClose={() => setReviewing(null)} onSave={result => { updateSavedAnalysis(active.id, result); refresh(); setReviewing(null); }} openSource={page => { const file = files.current.get(active.id); if (!file) { setError('Reattach the original document in the review panel to open it. Its content is not retained in browser history.'); return; } const url = URL.createObjectURL(file); urls.current.add(url); window.open(url + (page ? `#page=${page}` : ''), '_blank', 'noopener,noreferrer'); }} attachSource={async file => { if (!active.result.trust?.sourceHash || await fileHash(file) !== active.result.trust.sourceHash) throw new Error('This file does not match the originally analyzed document.'); files.current.set(active.id, file); }} />}
      {comparison && (reviewedSelection[0].result.discipline === 'design' || reviewedSelection[0].result.discipline === 'trade') ? <ReviewedBidComparison key={reviewedSelection.map(bid=>bid.id).join(':')} kind={reviewedSelection[0].result.discipline} realBids={reviewedSelection.map(bid=>bid.result)} onSave={(index,result)=>{updateSavedAnalysis(reviewedSelection[index].id,result);refresh();}} onOpenSource={(index,page)=>{const file=files.current.get(reviewedSelection[index].id);if(!file){setError('Reattach the original in Review source to open it.');return;}const url=URL.createObjectURL(file);urls.current.add(url);window.open(url+(page?`#page=${page}`:''),'_blank','noopener,noreferrer');}} /> : <section className="rounded-2xl border bg-white p-5 md:p-6"><h2 className="text-xl font-semibold">Compare reviewed bids</h2>{!comparison && <p className="mt-3 text-sm text-slate-600">{comparisonError || 'Select two to five reviewed bids above. Prices must use the same currency and discipline.'}</p>}{comparison && <><p className="mt-3 rounded-lg bg-blue-50 p-4 text-sm text-blue-950">{comparison.summary}</p><div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-3">Bid</th><th className="p-3">Base</th><th className="p-3">Selected options</th><th className="p-3">Custom</th><th className="p-3">Adjusted total</th><th className="p-3">Remaining reconciliation difference</th><th className="p-3">Exclusions</th></tr></thead><tbody>{reviewedSelection.map(bid => <tr key={bid.id} className="border-b"><td className="p-3">{bid.result.contractor_name}</td>{(['base', 'options', 'custom', 'adjusted'] as const).map(key => <td key={key} className="p-3 tabular-nums">{bidPricing(bid.result)[key].toFixed(2)} {currencyOf(bid.result)}</td>)}<td className="p-3">{bid.result.trust!.difference?.toFixed(2) ?? 'Unknown'}</td><td className="p-3">{bid.result.exclusions?.join('; ') || 'None extracted'}</td></tr>)}</tbody></table></div><h3 className="mt-5 font-semibold">Questions to resolve before choosing a bidder</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-sm">{[...new Set(clarificationQuestions(reviewedSelection.map(bid => bid.result)))].slice(0, 30).map((question, i) => <li key={i}>{question}</li>)}</ul><div className="mt-5 flex flex-wrap gap-3"><button disabled={exporting} onClick={() => exportComparison('xlsx')} className="rounded-lg bg-slate-900 px-4 py-3 text-white">Export evidence workbook</button><button disabled={exporting} onClick={() => exportComparison('pdf')} className="rounded-lg border px-4 py-3">Export comparison PDF</button></div><p className="mt-3 text-xs text-slate-500">Reports include source quotations, corrections, remaining warnings and clarification questions. This comparison does not rank best value or estimate missing prices.</p></>}</section>}
    </div>}
  </div></main>;
}
