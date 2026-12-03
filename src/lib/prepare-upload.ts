import { upload } from '@vercel/blob/client';
import { processDocument, detectFileType, type ProcessedDocument } from './document-processor';
import { MAX_UPLOAD_BYTES } from './upload-policy';

export async function prepareUpload(file: File, userId: string, signal?: AbortSignal): Promise<ProcessedDocument> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('File size must be less than 75MB.');
  if (/\.docx?$/i.test(file.name)) throw new Error('Please export Word documents as PDF before uploading.');
  if (file.size <= 2 * 1024 * 1024) return processDocument(file);
  const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  const blob = await upload(`temp/${userId}/${crypto.randomUUID()}.${extension}`, file, {
    access: 'private', multipart: true, handleUploadUrl: '/api/blob/upload', abortSignal: signal,
  });
  return {
    content: blob.pathname,
    fileType: detectFileType(file.name, file.type),
    fileName: file.name,
    isBase64: false,
    useBlobStorage: true,
  };
}
