import type { Metadata } from 'next';
import Link from 'next/link';
import MarketingShell from '@/components/marketing/MarketingShell';
import BillingButtons from '@/components/marketing/BillingButtons';
import { PROJECT_PACK, PROJECT_FEATURES, TEAM_PLAN, ENTERPRISE_PLAN, CONTACT_URL, BOOK_CALL_URL } from '@/lib/billing/plan';
import { billingEnabled } from '@/lib/billing/stripe';
export const metadata: Metadata = {
  title: 'Project Packs, Team & Custom Deployment | Levelr',
  description: '20 bid extractions for $149 once. Active Team enquiries at $399/month for 100 extractions. Custom deployments from $5,000. Try the free interactive demo.',
};
export default function PricingPage() {
  const enabled = billingEnabled();
  return <MarketingShell><main className="mx-auto max-w-7xl px-5 pt-14 md:px-10">
    <div className="mx-auto max-w-3xl text-center">
      <p className="text-sm font-semibold uppercase tracking-wider text-blue-700">One project. An active team. Your own deployment.</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight md:text-5xl">Bid review that fits<br/>the way you work.</h1>
      <p className="mt-5 text-lg leading-8 text-slate-600">Start with one project, discuss a team rollout, or build Levelr around your own systems.</p>
    </div>
    <section className="mt-9 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-6" aria-label="Free interactive demo">
      <div><h2 className="text-lg font-semibold">Interactive demo · Free</h2><p className="mt-2 max-w-3xl text-sm leading-7 text-slate-600">Try CM insurance leveling, AIA design or HVAC bids. Inspect source-linked flags, add quoted options and export the comparison. No account, card or upload needed.</p></div>
      <Link href="/demo" className="rounded-lg border border-slate-300 px-5 py-3 text-center font-semibold hover:bg-slate-50">Try it now</Link>
    </section>
    <div className="mt-7 grid items-stretch gap-6 lg:grid-cols-3">
      <section className="flex flex-col rounded-2xl border-2 border-blue-600 bg-white p-7 shadow-lg shadow-blue-100">
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">For a live project</p><h2 className="mt-3 text-2xl font-semibold">{PROJECT_PACK.name}</h2>
        <p className="mt-6"><span className="text-5xl font-semibold tracking-tight">${PROJECT_PACK.price}</span><span className="ml-2 text-slate-500">USD once</span></p>
        <p className="mt-3 text-sm leading-7 text-slate-600">{PROJECT_PACK.extractions} bid extractions. One payment, with no recurring charge. Buy another pack when you need more.</p>
        <ul className="my-7 flex-1 space-y-3 text-sm leading-6 text-slate-700">{PROJECT_FEATURES.map(feature=><li key={feature} className="flex gap-3"><span aria-hidden="true" className="font-bold text-blue-700">✓</span>{feature}</li>)}</ul>
        {enabled?<BillingButtons/>:<Link href="/sign-up" className="rounded-lg bg-blue-700 px-5 py-3 text-center font-semibold text-white">Create your workspace</Link>}
      </section>
      <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-7">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Team rollout · by enquiry</p><h2 className="mt-3 text-2xl font-semibold">{TEAM_PLAN.name}</h2>
        <p className="mt-6"><span className="text-5xl font-semibold tracking-tight">${TEAM_PLAN.monthlyPrice}</span><span className="ml-2 text-slate-500">USD / month</span></p>
        <p className="mt-3 text-sm leading-7 text-slate-600">Proposed {TEAM_PLAN.extractions}-bid monthly allowance for developers, GCs and preconstruction teams running bids every week.</p>
        <div className="my-7 flex-1"><p className="text-sm font-semibold">Discuss your team’s requirements</p><ul className="mt-3 space-y-3 text-sm leading-6 text-slate-600"><li>Multiple team users and a shared allowance</li><li>Saved scope checklists for repeat reviews</li><li>Team onboarding and workflow setup</li></ul><p className="mt-5 rounded-lg bg-amber-50 p-3 text-xs leading-6 text-amber-900">Team accounts and saved shared checklists are not available in the self-service app yet. We’ll agree supported features and launch timing before taking payment.</p></div>
        <a href={CONTACT_URL} className="rounded-lg border border-slate-300 px-5 py-3 text-center font-semibold hover:bg-slate-50">Discuss Active Team</a>
      </section>
      <section className="flex flex-col rounded-2xl bg-[#16263d] p-7 text-white">
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-200">Built with Dandolo Digital</p><h2 className="mt-3 text-2xl font-semibold">{ENTERPRISE_PLAN.name}</h2>
        <p className="mt-6 text-sm text-slate-300">Starting at</p><p className="mt-1 text-5xl font-semibold tracking-tight">${ENTERPRISE_PLAN.startingPrice.toLocaleString('en-US')}</p><p className="mt-3 text-sm leading-7 text-slate-300">Custom engagement · scoped and quoted before work begins.</p>
        <div className="my-7 flex-1"><p className="text-sm leading-7 text-slate-200">Need Levelr customized to your CSI/AIA divisions, deployed inside your own Microsoft 365/cloud tenant, or connected to Procore/Yardi? Book a call.</p><ul className="mt-5 space-y-3 text-sm leading-6 text-slate-300"><li>Custom scope structures and review workflows</li><li>Private deployment and data requirements</li><li>Integration discovery for your existing tools</li></ul><p className="mt-5 text-xs leading-6 text-slate-300">These are custom build options, agreed after discovery. Microsoft 365, Procore and Yardi connections are not included in the standard app.</p></div>
        <a href={BOOK_CALL_URL} className="rounded-lg bg-white px-5 py-3 text-center font-semibold text-[#16263d]">Book a call with Dandolo Digital</a>
      </section>
    </div>
    <p className="mt-5 text-sm text-slate-500">All prices in USD. Applicable taxes may be added at checkout or in your proposal. No automatic extraction overage charges.</p>
    <section className="mx-auto mt-12 max-w-3xl divide-y divide-slate-200">{[
      ['What counts as a bid?', 'One document submitted for AI extraction uses one credit. Manual retries and failed attempts also count. Reviewing, comparing and exporting saved results do not use credits. A 20-bid pack means 20 document extraction attempts, not 20 projects.'],
      ['Does a Project Pack renew or expire?', 'No subscription or automatic renewal. Unused credits do not expire and are linked to the account that bought the pack. Buy another pack to add 20 more credits. Credits are for individual use; team sharing is not available in the standard workspace.'],
      ['Can I process all 20 bids at once?', 'Queue up to five documents at a time and repeat as needed. Daily and short-term service limits apply to protect availability; the allowance is not a guarantee of unlimited concurrent processing.'],
      ['What if I already have Starter?', 'Your existing Starter subscription keeps its agreed price and monthly allowance. Manage or cancel it through billing. A Project Pack is an optional additional purchase, and does not change or cancel your subscription. Available monthly credits are used before Project Pack credits.'],
      ['Does the Team price include team features today?', 'No self-service Team checkout is offered yet. Contact Dandolo Digital to discuss users, shared allowances, saved scope checklists and timing. A team rollout is confirmed before payment; buying a Project Pack does not enable these features.'],
      ['Where do my documents and history live?', 'Saved history stays encrypted on your current browser and device, even though your credit balance is attached to your account. AI extraction sends document content through authenticated APIs to Anthropic. Larger files use private temporary storage, with cleanup after processing. Standard plans do not include cloud history sync.'],
    ].map(([question, answer])=><details key={question} className="py-5"><summary className="cursor-pointer text-base font-semibold">{question}</summary><p className="mt-3 text-base leading-7 text-slate-600">{answer}</p></details>)}</section>
  </main></MarketingShell>;
}
