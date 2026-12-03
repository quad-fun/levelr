import { NextResponse } from 'next/server';
import { authorizeRequest } from '@/lib/auth';
export async function GET() {
  const user = await authorizeRequest(); if (typeof user !== 'string') return user;
  const checks = { aiCredential: Boolean(process.env.CLAUDE_API_KEY), privateStorage: Boolean(process.env.PRIVATE_BLOB_READ_WRITE_TOKEN), historyEncryption: (process.env.STORAGE_ENCRYPTION_SECRET?.length ?? 0) >= 64, productionAuth: process.env.VERCEL_ENV !== 'production' || Boolean(process.env.CLERK_SECRET_KEY?.startsWith('sk_live_') && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith('pk_live_')) };
  return NextResponse.json({ status: Object.values(checks).every(Boolean) ? 'configured' : 'configuration_required', checks, model: process.env.CLAUDE_MODEL || 'claude-sonnet-4-6', note: 'Configuration health only. Provider and extraction quality are verified by the opt-in evaluation harness.' }, { status: Object.values(checks).every(Boolean) ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}
