import { Request, Router } from 'express';
import { LocalAuthService } from '../../auth/LocalAuthService';
import { ValidationError } from '../../errors/BackendError';
import { requireAuth, SESSION_COOKIE_NAME } from '../middleware/authMiddleware';
import { asyncHandler, requireObjectBody } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../types';

function isHttpsRequest(req: Request): boolean {
  const proto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
  return req.secure || proto === 'https';
}

function getCookieOptions(req: Request, maxAgeMs: number) {
  const https = isHttpsRequest(req);
  return {
    httpOnly: true,
    path: '/',
    maxAge: maxAgeMs,
    ...(https
      ? { secure: true, sameSite: 'none' as const, partitioned: true }
      : { sameSite: 'lax' as const }),
  };
}

export function createAuthRoutes(authService: LocalAuthService): Router {
  const router = Router();

  router.post(
    '/login',
    requireObjectBody,
    asyncHandler(async (req, res) => {
      const { email, password } = req.body as { email?: unknown; password?: unknown };
      if (typeof email !== 'string' || typeof password !== 'string') {
        throw new ValidationError('Email and password strings are required.');
      }

      const session = await authService.login(email, password);
      res.cookie(
        SESSION_COOKIE_NAME,
        session.token,
        getCookieOptions(req, 12 * 60 * 60 * 1000)
      );

      res.json({
        ok: true,
        data: session,
      });
    })
  );

  router.post(
    '/logout',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      authService.logout(req.tokenId);
      const https = isHttpsRequest(req);
      res.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        path: '/',
        ...(https ? { secure: true, sameSite: 'none' as const } : { sameSite: 'lax' as const }),
      });
      res.json({
        ok: true,
        data: { loggedOut: true },
      });
    })
  );

  router.get(
    '/me',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      res.json({
        ok: true,
        data: {
          user: req.userProfile,
          authMode: 'LOCAL_MVP_AUTH',
        },
      });
    })
  );

  router.post(
    '/forgot-password',
    requireObjectBody,
    asyncHandler(async (req, res) => {
      const { email } = req.body as { email?: unknown };
      if (typeof email !== 'string') {
        throw new ValidationError('Email string is required.');
      }
      const result = authService.requestPasswordRecovery(email);
      res.json({ ok: true, data: result });
    })
  );

  return router;
}
