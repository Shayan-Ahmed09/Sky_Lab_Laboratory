import crypto from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function randomToken(length = 4): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let index = 0; index < length; index += 1) {
    out += ALPHABET[bytes[index]! % ALPHABET.length];
  }
  return out;
}

/** Human-readable booking reference, e.g. SKL-260511-7K2Q. */
export function generateBookingReference(dateStr: string): string {
  return `SKL-${dateStr.replaceAll('-', '').slice(2)}-${randomToken(4)}`;
}

/** Human-readable payment reference, e.g. PAY-261211-9XQ2. */
export function generatePaymentReference(dateStr: string): string {
  return `PAY-${dateStr.replaceAll('-', '').slice(2)}-${randomToken(4)}`;
}
