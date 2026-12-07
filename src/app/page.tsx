import Link from 'next/link';
import MarketingShell from '@/components/marketing/MarketingShell';
import DetailedDemo from '@/components/marketing/DetailedDemo';
import { STARTER_PLAN } from '@/lib/billing/plan';
export default function HomePage() {
  return <MarketingShell><main>
    <section className="mx-auto max-w-7xl px-5 pt-12 pb-9 md:px-10 md:pt-16">
      <p className="text-sm font-semibold uppercase tracking-[.15em] text-blue-700">Bid review, with the evidence</p>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-3xl"><h1 className="text-4xl leading-[1.08] font-semibold tracking-[-.045em] md:text-5xl">See what each bid really includes.</h1><p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Catch insurance exclusions that change a CM bid’s apparent price. Compare construction, AIA design or trade scope, check source-linked flags and add quoted options to compare on a clearer basis.</p></div>
        <div><Link href="/sign-up" className="inline-block rounded-lg bg-blue-700 px-6 py-3.5 font-semibold text-white hover:bg-blue-800">Create your workspace</Link><p className="mt-3 text-sm text-slate-500">Try the full comparison below. No account needed.</p></div>
      </div>
    </section>
    <section aria-label="Try the full bid comparison" className="mx-auto max-w-7xl px-5 pb-16 md:px-10">
      <DetailedDemo />
      <p className="mt-4 text-sm leading-6 text-slate-500">All sample firms, proposals, findings and prices are synthetic. This interactive comparison uses the same component as the app, runs in your browser and makes no AI calls.</p>
    </section>
    <section className="border-y border-slate-200 bg-white"><div className="mx-auto max-w-7xl px-5 py-16 md:px-10"><div className="flex flex-wrap items-end justify-between gap-5"><h2 className="max-w-lg text-3xl leading-tight font-semibold tracking-tight">Less copying into spreadsheets.<br />More time asking the right questions.</h2><p className="max-w-sm text-base leading-7 text-slate-600">A focused workflow from the first proposal to a comparison you can share.</p></div><div className="mt-10 grid gap-8 md:grid-cols-3">{[
      ['Extract the stated facts', 'Upload PDF, Excel, image or text bids. Keep prices, optional services and exclusions linked to quotations from the document.'],
      ['Review and adjust', 'Check the original before comparing. Select priced options, add custom services and keep the base price visible.'],
      ['Compare and follow up', 'See the price breakdown, record the remaining questions and export a readable Excel workbook or PDF.'],
    ].map(([title, body]) => <article key={title} className="border-t-2 border-blue-600 pt-5"><h3 className="text-lg font-semibold">{title}</h3><p className="mt-3 text-base leading-7 text-slate-600">{body}</p></article>)}</div></div></section>
    <section className="mx-auto grid max-w-7xl gap-12 px-5 py-16 md:px-10 lg:grid-cols-2"><div><p className="text-sm font-semibold uppercase tracking-wider text-blue-700">Your source. Your decision.</p><h2 className="mt-4 text-3xl font-semibold tracking-tight">Know where a number came from.</h2><p className="mt-5 max-w-lg text-base leading-7 text-slate-600">AI extraction can make mistakes. Levelr asks you to review the facts before comparing, keeps corrections separate from original quotations, and leaves missing prices unpriced.</p><Link href="/docs" className="mt-5 inline-block font-semibold text-blue-700 underline underline-offset-4">See how the workflow works</Link></div><dl className="divide-y divide-slate-200">{[['Where is my history?', 'Encrypted on your current browser and device. Download backups to keep a recoverable copy.'], ['Who processes my documents?', 'Authenticated APIs send document content to Anthropic. Larger files use private temporary Vercel storage.'], ['Will it pick a winning bidder?', 'You decide. Different wording, unpriced scope and exclusions become questions to resolve with the bidders.']].map(([q, a]) => <div key={q} className="py-5 first:pt-0"><dt className="font-semibold">{q}</dt><dd className="mt-2 text-base leading-7 text-slate-600">{a}</dd></div>)}</dl></section>
    <section className="mx-auto max-w-7xl px-5 md:px-10"><div className="flex flex-wrap items-center justify-between gap-8 rounded-2xl bg-[#16263d] px-7 py-10 text-white md:px-12"><div><p className="text-sm text-blue-200">Simple monthly pricing</p><h2 className="mt-2 text-3xl font-semibold">${STARTER_PLAN.monthlyPrice}/month. {STARTER_PLAN.extractions} bid extractions.</h2><p className="mt-3 max-w-xl leading-7 text-slate-300">Keep comparing and exporting your saved bids without extra AI charges. Start by trying the sample.</p></div><Link href="/pricing" className="rounded-lg bg-white px-6 py-3 font-semibold text-[#16263d] hover:bg-blue-50">See the plan</Link></div></section>
  </main></MarketingShell>;
}
