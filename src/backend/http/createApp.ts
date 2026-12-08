import cors from 'cors';
import express, { Express, Request } from 'express';
import { ForbiddenError } from '../errors/BackendError';
import { LocalBackendContext } from '../localContainer';
import { createAuthenticateMiddleware } from './middleware/authMiddleware';
import { errorHandler, notFoundApiHandler } from './middleware/errorHandler';
import { createAcademicRoutes } from './routes/academicRoutes';
import { createAuthRoutes } from './routes/authRoutes';
import { createImportAndSystemRoutes } from './routes/importAndSystemRoutes';
import { createPeopleAndOpsRoutes } from './routes/peopleRoutes';
import { createPublicRoutes } from './routes/publicRoutes';
import { createScheduleRoutes } from './routes/scheduleRoutes';

function buildAllowedOrigins(): Set<string> {
  const allowed = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]);

  const envOrigins = [
    process.env.APP_URL,
    ...(process.env.CLASSORA_CORS_ORIGINS ?? '').split(','),
  ];

  for (const raw of envOrigins) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      allowed.add(new URL(trimmed).origin);
    } catch {
      // Ignore malformed origin entries
    }
  }

  return allowed;
}

function isOriginPermitted(
  req: { headers: Record<string, string | string[] | undefined> },
  origin: string,
  allowlist: Set<string>
): boolean {
  if (allowlist.has(origin)) return true;

  const forwardedHost = req.headers['x-forwarded-host'];
  const hostHeader = req.headers.host;
  const hostRaw = Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost;
  const host = hostRaw || (Array.isArray(hostHeader) ? hostHeader[0] : hostHeader);
  if (!host) return false;

  try {
    const originUrl = new URL(origin);
    return originUrl.host.toLowerCase() === host.split(',')[0].trim().toLowerCase();
  } catch {
    return false;
  }
}

export function createApp(ctx: LocalBackendContext): Express {
  if (!ctx.backend.auth) {
    throw new Error('LocalBackendContext must include initialized LocalAuthService.');
  }

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const allowedOrigins = buildAllowedOrigins();

  app.use(
    '/api',
    cors((req, callback) => {
      const origin = req.headers.origin;
      if (!origin || isOriginPermitted(req, origin, allowedOrigins)) {
        callback(null, {
          origin: origin || true,
          credentials: true,
          methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
          allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
        });
      } else {
        callback(new ForbiddenError(`Origin ${origin} is not permitted by CORS policy.`));
      }
    })
  );

  app.use('/api', express.json({ limit: '1mb' }));
  app.use('/api', createAuthenticateMiddleware(ctx.backend.auth));

  const apiRouter = express.Router();
  apiRouter.use(createPublicRoutes(ctx.db, ctx.backend));
  apiRouter.use('/auth', createAuthRoutes(ctx.backend.auth));
  apiRouter.use(createAcademicRoutes(ctx.backend));
  apiRouter.use(createScheduleRoutes(ctx.backend));
  apiRouter.use(createPeopleAndOpsRoutes(ctx.backend));
  apiRouter.use(createImportAndSystemRoutes(ctx.db, ctx.backend));
  apiRouter.use(notFoundApiHandler);

  app.use('/api', apiRouter);
  app.use('/api', errorHandler);

  return app;
}
