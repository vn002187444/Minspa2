import { createHmac, timingSafeEqual } from 'node:crypto';

export interface BookingTokenPayload {
  customerId: string;
  bookingId: string;
  exp: number;
}

function getSigningSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error('[SECURITY] JWT_SECRET is missing or too short (min 16 chars). Fail-closed.');
  }
  return secret;
}

function signSegment(encodedPayload: string, secret: string): string {
  return createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

export function signBookingToken(input: {
  customerId: string;
  bookingId: string;
  ttlSeconds?: number;
}): string {
  const secret = getSigningSecret();
  const payload: BookingTokenPayload = {
    customerId: String(input.customerId),
    bookingId: String(input.bookingId),
    exp: Math.floor(Date.now() / 1000) + (input.ttlSeconds ?? 3600),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signSegment(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

export function verifyBookingToken(token: string | null | undefined): BookingTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  let secret: string;
  try {
    secret = getSigningSecret();
  } catch {
    return null;
  }

  const expectedSig = signSegment(encodedPayload, secret);
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<BookingTokenPayload>;

    if (
      typeof parsed.customerId !== 'string' ||
      !parsed.customerId.trim() ||
      typeof parsed.bookingId !== 'string' ||
      !parsed.bookingId.trim() ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp)
    ) {
      return null;
    }

    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }

    return {
      customerId: parsed.customerId,
      bookingId: parsed.bookingId,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}
