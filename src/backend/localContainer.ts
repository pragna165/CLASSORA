import { TokenService } from './auth/TokenService';
import { LocalSeedPasswordConfig } from './local/localDevAuthSeed';
import { LocalJsonDatabase } from './local/LocalJsonDatabase';
import { createPersistentJsonRepositories } from './local/PersistentJsonRepositories';
import {
  ClassoraBackendContainer,
  createClassoraBackend,
} from './services/ClassoraBackendContainer';

export interface LocalBackendContext {
  db: LocalJsonDatabase;
  backend: ClassoraBackendContainer;
  tokenService: TokenService;
}

export interface CreateLocalBackendOptions {
  dataDir?: string;
  authSecret?: string;
  seedOverrides?: LocalSeedPasswordConfig;
}

export async function createLocalPersistentBackend(
  options: CreateLocalBackendOptions = {}
): Promise<LocalBackendContext> {
  const db = new LocalJsonDatabase(options.dataDir, options.seedOverrides);
  await db.initialize();
  const repositories = createPersistentJsonRepositories(db);
  const tokenService = new TokenService(options.authSecret);
  const backend = createClassoraBackend(repositories, { tokenService });
  return { db, backend, tokenService };
}
