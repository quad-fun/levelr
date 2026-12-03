import { readRequestJson } from '@/lib/request-json';
import { reserveUploadUsage } from '@/lib/ai/quota';
import { AnalysisServiceError } from '@/lib/ai/errors';
import { NextRequest, NextResponse } from 'next/server';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { authorizeRequest } from '@/lib/auth';
import { privateBlobToken } from '@/lib/private-uploads';
import { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES, ownedUploadPath } from '@/lib/upload-policy';

export async function POST(request: NextRequest) {
  try {
    const body = await readRequestJson<HandleUploadBody>(request, 8192);
    // Completion webhooks have no user cookie. handleUpload verifies their Blob
    // signature; authorization is mandatory when minting a client upload token.
    let userId: string | null = null;
    if (body.type !== 'blob.upload-completed') {
      const result = await authorizeRequest(request);
      if (typeof result !== 'string') return result;
      userId = result;
    }
    const response = await handleUpload({
      body, request, token: privateBlobToken(),
      onBeforeGenerateToken: async pathname => {
        if (!userId) throw new Error('Authentication required');
        ownedUploadPath(pathname, userId);
        await reserveUploadUsage(userId);
        return {
          allowedContentTypes: ALLOWED_UPLOAD_TYPES,
          maximumSizeInBytes: MAX_UPLOAD_BYTES,
          addRandomSuffix: false,
          allowOverwrite: false,
          validUntil: Date.now() + 15 * 60 * 1000,
          cacheControlMaxAge: 60,
          ttlDays: 1,
        };
      },
    });
    return NextResponse.json(response, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof AnalysisServiceError) return NextResponse.json({ error: error.message }, { status: error.status, headers: error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : {} });
    return NextResponse.json({ error: 'Unable to authorize this upload' }, { status: 400 });
  }
}
