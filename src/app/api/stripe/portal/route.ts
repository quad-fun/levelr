import { NextRequest, NextResponse } from 'next/server';
import { authorizeRequest } from '@/lib/auth';
import { billingEnabled, billingError, billingOrigin, customerFor } from '@/lib/billing/stripe';
export async function POST(request: NextRequest) {
  const userId = await authorizeRequest(request); if (typeof userId !== 'string') return userId;
  if (!billingEnabled()) return NextResponse.json({ error: 'Billing is not open yet.' }, { status: 503 });
  try {
    const { stripe, customerId } = await customerFor(userId);
    if (!customerId) return NextResponse.json({ error: 'No billing account yet. Choose Starter to subscribe.' }, { status: 404 });
    const session = await stripe.billingPortal.sessions.create({ customer: customerId, ...(process.env.STRIPE_PORTAL_CONFIGURATION_ID ? { configuration: process.env.STRIPE_PORTAL_CONFIGURATION_ID } : {}), return_url: `${billingOrigin()}/pricing` });
    return NextResponse.json({ url: session.url }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return billingError(error); }
}
