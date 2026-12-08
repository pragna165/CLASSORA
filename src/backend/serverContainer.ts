import { createServerAdminSupabaseClient } from './repositories/supabase/SupabaseClientFactory';
import { createSupabaseRepositories } from './repositories/supabase/SupabaseRepositories';
import {
  ClassoraBackendContainer,
  createClassoraBackend,
} from './services/ClassoraBackendContainer';

/**
 * Server-side entrypoint for creating a privileged Supabase-backed CLASSORA backend instance.
 * MUST ONLY be imported in Node.js server contexts (Edge/API handlers/scripts), never browser bundles.
 */
export function createSupabaseServerBackend(): ClassoraBackendContainer {
  const adminClient = createServerAdminSupabaseClient();
  const repositories = createSupabaseRepositories(adminClient);
  return createClassoraBackend(repositories);
}
