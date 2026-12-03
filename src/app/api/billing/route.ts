import { NextRequest, NextResponse } from 'next/server';
import { authorizeRequest } from '@/lib/auth';
import { billingError, entitlement } from '@/lib/billing/stripe';
import { STARTER_PLAN } from '@/lib/billing/plan';
export async function GET(request: NextRequest) {
  const userId = await authorizeRequest(request); if (typeof userId !== 'string') return userId;
  try {
    const state = await entitlement(userId);
    return NextResponse.json({ mode: state.mode, used: state.used, limit: state.mode === 'paid' ? STARTER_PLAN.extractions : null, renewsAt: state.period?.end ?? null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return billingError(error); }
}
