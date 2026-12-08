import crypto from 'node:crypto';
import { UserRole } from '../../types';
import { UnauthorizedError } from '../errors/BackendError';

export interface SignedTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  jti: string;
  iat: number;
  exp: number;
  mode: 'LOCAL_MVP_AUTH';
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

/**
 * Signed token manager for Local MVP Authentication (NOT production Supabase Auth).
 * Uses HMAC-SHA256 with timing-safe signature comparison and an in-memory revocation list.
 */
export class TokenService {
  private readonly secret: Buffer;
  private readonly ttlSeconds: number;
  private readonly revokedTokenIds = new Set<string>();

  constructor(secretOverride?: string, ttlSeconds = 12 * 60 * 60) {
    const envSecret = secretOverride ?? process.env.CLASSORA_AUTH_SECRET?.trim();
    this.secret = envSecret
      ? Buffer.from(envSecret, 'utf8')
      : crypto.randomBytes(32);
    this.ttlSeconds = ttlSeconds;
  }

  sign(user: { id: string; email: string; name: string; role: UserRole }): {
    token: string;
    expiresAt: string;
    payload: SignedTokenPayload;
  } {
    const nowSec = Math.floor(Date.now() / 1000);
    const expSec = nowSec + this.ttlSeconds;
    const header = { alg: 'HS256', typ: 'JWT' };
    const payload: SignedTokenPayload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      jti: crypto.randomBytes(12).toString('hex'),
      iat: nowSec,
      exp: expSec,
      mode: 'LOCAL_MVP_AUTH',
    };

    const headerPart = base64UrlEncode(JSON.stringify(header));
    const payloadPart = base64UrlEncode(JSON.stringify(payload));
    const signingInput = `${headerPart}.${payloadPart}`;
    const signature = crypto
      .createHmac('sha256', this.secret)
      .update(signingInput)
      .digest('base64url');

    return {
      token: `${signingInput}.${signature}`,
      expiresAt: new Date(expSec * 1000).toISOString(),
      payload,
    };
  }

  verify(token: string): SignedTokenPayload {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedError('Malformed authentication token.');
    }
    const [headerPart, payloadPart, sigPart] = parts;
    const signingInput = `${headerPart}.${payloadPart}`;
    const expectedSig = crypto
      .createHmac('sha256', this.secret)
      .update(signingInput)
      .digest('base64url');

    const providedBuf = Buffer.from(sigPart, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      throw new UnauthorizedError('Invalid authentication token signature.');
    }

    let parsed: SignedTokenPayload;
    try {
      parsed = JSON.parse(base64UrlDecode(payloadPart)) as SignedTokenPayload;
    } catch {
      throw new UnauthorizedError('Unreadable authentication token payload.');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed.sub || !parsed.role || !parsed.jti || typeof parsed.exp !== 'number') {
      throw new UnauthorizedError('Incomplete authentication token claims.');
    }
    if (parsed.exp <= nowSec) {
      throw new UnauthorizedError('Authentication session has expired. Please sign in again.');
    }
    if (this.revokedTokenIds.has(parsed.jti)) {
      throw new UnauthorizedError('Authentication token has been revoked.');
    }

    return parsed;
  }

  revoke(jti: string): void {
    this.revokedTokenIds.add(jti);
  }
}
