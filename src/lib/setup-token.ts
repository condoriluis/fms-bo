import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';

/** En producción siempre hace falta; en desarrollo, solo si está definido. */
export const isSetupTokenRequired = () =>
  process.env.NODE_ENV === 'production' || !!process.env.SETUP_TOKEN;

const digest = (value: string) => createHash('sha256').update(value).digest();

export function isValidSetupToken(value: string | undefined): boolean {
  if (!isSetupTokenRequired()) return true;
  const expected = process.env.SETUP_TOKEN;
  return !!expected && timingSafeEqual(digest(value ?? ''), digest(expected));
}
