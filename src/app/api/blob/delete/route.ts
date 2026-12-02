import { NextRequest, NextResponse } from 'next/server';
import { authorizeRequest } from '@/lib/auth';
import { deleteUpload } from '@/lib/private-uploads';
import { ownedUploadPath } from '@/lib/upload-policy';

export async function POST(request: NextRequest) {
  const userId = await authorizeRequest(request);
  if (typeof userId !== 'string') return userId;
  let pathname: string;
  try { pathname = ownedUploadPath((await request.json()).pathname, userId); }
  catch { return NextResponse.json({ error: 'Upload access denied' }, { status: 403 }); }
  try {
    await deleteUpload(pathname, userId);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Unable to remove temporary upload' }, { status: 502 });
  }
}
