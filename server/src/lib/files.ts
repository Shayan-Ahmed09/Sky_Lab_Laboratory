import path from 'node:path';
import { badRequest } from './errors';

export const ALLOWED_REPORT_TYPES = [
  { mime: 'application/pdf', extension: 'pdf', magic: [0x25, 0x50, 0x44, 0x46] },
  { mime: 'image/png', extension: 'png', magic: [0x89, 0x50, 0x4e, 0x47] },
  { mime: 'image/jpeg', extension: 'jpg', magic: [0xff, 0xd8, 0xff] },
  { mime: 'image/jpeg', extension: 'jpeg', magic: [0xff, 0xd8, 0xff] },
] as const;

export function sanitizeFileName(name: string): string {
  return path
    .basename(name)
    .replace(/[^\w.\- ]+/g, '_')
    .replace(/\s+/g, '-')
    .slice(0, 120) || 'report';
}

/**
 * Extension AND content sniffing. A file must match an allowed extension,
 * a client-declared MIME type, and the actual magic bytes.
 */
export function validateReportFile(file: {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}): { mime: string; extension: string; safeName: string } {
  return validateDocument(file, 'report');
}

/** Payment receipts use the same magic-byte checks but clearer messages. */
export function validateReceiptFile(file: {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}): { mime: string; extension: string; safeName: string } {
  return validateDocument(file, 'receipt');
}

function validateDocument(
  file: {
    originalname: string;
    mimetype: string;
    buffer: Buffer;
    size: number;
  },
  kind: 'report' | 'receipt',
): { mime: string; extension: string; safeName: string } {
  const label = kind === 'report' ? 'report' : 'payment receipt';
  const extension = path.extname(file.originalname).replace('.', '').toLowerCase();
  const allowed = ALLOWED_REPORT_TYPES.find((type) => type.extension === extension);
  if (!allowed) {
    throw badRequest(`Only PDF, PNG and JPEG ${label} files are supported.`);
  }
  if (file.mimetype !== allowed.mime) {
    throw badRequest(`The ${label} content type does not match its extension.`);
  }
  if (!file.buffer || file.size === 0) {
    throw badRequest(`The uploaded ${label} is empty.`);
  }
  const header = file.buffer.subarray(0, allowed.magic.length);
  const matches = allowed.magic.every((byte, index) => header[index] === byte);
  if (!matches) {
    throw badRequest(`The file does not appear to be a valid PDF, PNG or JPEG ${label}.`);
  }
  return { mime: allowed.mime, extension: allowed.extension, safeName: sanitizeFileName(file.originalname) };
}
