import { NextFunction, Response } from 'express';
import { LocalAuthService } from '../../auth/LocalAuthService';
import { ForbiddenError, UnauthorizedError } from '../../errors/BackendError';
import { UserRole } from '../../../types';
import { AuthenticatedRequest } from '../types';

export const SESSION_COOKIE_NAME = 'classora_mvp_session';

function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

function isSafeMethod(method: string): boolean {
  return method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
}

function verifyCookieCsrf(req: AuthenticatedRequest): boolean {
  if (req.headers['x-requested-with'] === 'CLASSORA-SPA') {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost.toLowerCase() === host.split(',')[0].trim().toLowerCase();
    } catch {
      return false;
    }
  }
  return false;
}

export function createAuthenticateMiddleware(authService: LocalAuthService) {
  return async (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.slice('Bearer '.length).trim();
        if (token) {
          const resolved = await authService.resolveActorFromToken(token);
          req.actor = resolved.actor;
          req.userProfile = resolved.profile;
          req.tokenId = resolved.tokenId;
          req.authTransport = 'bearer';
          return next();
        }
      }

      const cookies = parseCookies(req.headers.cookie);
      const cookieToken = cookies[SESSION_COOKIE_NAME];
      if (cookieToken) {
        if (!isSafeMethod(req.method) && !verifyCookieCsrf(req)) {
          return next(
            new ForbiddenError('Cross-origin cookie mutation rejected without matching origin or custom header.')
          );
        }
        const resolved = await authService.resolveActorFromToken(cookieToken);
        req.actor = resolved.actor;
        req.userProfile = resolved.profile;
        req.tokenId = resolved.tokenId;
        req.authTransport = 'cookie';
        return next();
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  if (!req.actor) {
    return next(new UnauthorizedError('Authentication required. Please sign in to continue.'));
  }
  return next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.actor) {
      return next(new UnauthorizedError('Authentication required.'));
    }
    if (!roles.includes(req.actor.role)) {
      return next(
        new ForbiddenError(`Role ${req.actor.role} is not authorized to access this resource.`)
      );
    }
    return next();
  };
}
