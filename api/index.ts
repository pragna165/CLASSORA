import 'dotenv/config';
import { createApp } from '../src/backend/http/createApp';
import { createRuntimeBackend } from '../src/backend/runtimeContainer';
import type { Request, Response, Express } from 'express';

let appPromise: Promise<Express> | null = null;

async function getApp(): Promise<Express> {
  if (!appPromise) {
    appPromise = (async () => {
      const ctx = await createRuntimeBackend({
        storageMode: 'SUPABASE_POSTGRES',
        authSecret: process.env.CLASSORA_AUTH_SECRET,
        uploadTmpDir: process.env.CLASSORA_UPLOAD_TMP_DIR,
      });
      return createApp(ctx);
    })();
  }
  return appPromise;
}

export default async function handler(req: Request, res: Response): Promise<void> {
  const app = await getApp();
  return app(req, res);
}