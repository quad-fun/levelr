export const MAX_UPLOAD_BYTES = 75 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/plain',
  'image/png',
  'image/jpeg',
];

// Accept pathnames only, never URLs, encoded separators or traversal segments.
// The Blob SDK resolves the store from our private token, not caller input.
export function ownedUploadPath(value: unknown, userId: string): string {
  if (typeof value !== 'string' || value.length > 512 ||
      !value.startsWith(`temp/${userId}/`) ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(value.slice(`temp/${userId}/`.length)) ||
      value.includes('..')) {
    throw new Error('Invalid upload or upload belongs to another account');
  }
  return value;
}
