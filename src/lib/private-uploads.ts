import 'server-only';
import { get, del } from '@vercel/blob';
import * as XLSX from 'xlsx';
import type { ProcessedDocument } from './document-processor';
import { ownedUploadPath, MAX_UPLOAD_BYTES } from './upload-policy';

export function privateBlobToken() {
  const token = process.env.PRIVATE_BLOB_READ_WRITE_TOKEN;
  if (!token) throw new Error('Private document storage is not configured');
  return token;
}

export async function deleteUpload(pathname: string, userId: string) {
  await del(ownedUploadPath(pathname, userId), { token: privateBlobToken() });
}

export async function readUpload(doc: ProcessedDocument, userId: string): Promise<ProcessedDocument> {
  const path = ownedUploadPath(doc.content, userId);
  const result = await get(path, { access: 'private', token: privateBlobToken(), useCache: false });
  if (!result || result.statusCode !== 200) throw new Error('Uploaded document was not found. Please upload it again.');
  if (result.blob.size > MAX_UPLOAD_BYTES) {
    await result.stream.cancel();
    throw new Error('Uploaded document exceeds the size limit');
  }
  const buffer = Buffer.from(await new Response(result.stream).arrayBuffer());
  if (buffer.length > MAX_UPLOAD_BYTES) throw new Error('Uploaded document exceeds the size limit');
  let content: string;
  if (doc.fileType === 'excel') {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    content = workbook.SheetNames.map(name => `=== ${name} ===\n${XLSX.utils.sheet_to_csv(workbook.Sheets[name])}`).join('\n\n');
  } else if (doc.fileType === 'text') {
    content = buffer.toString('utf8');
  } else {
    content = `data:${result.blob.contentType};base64,${buffer.toString('base64')}`;
  }
  return { ...doc, content, isBase64: ['image', 'pdf'].includes(doc.fileType), useBlobStorage: false };
}
