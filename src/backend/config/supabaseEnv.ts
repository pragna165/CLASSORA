import { ConfigurationError } from '../errors/BackendError';

export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
}

export interface SupabaseServerConfig {
  url: string;
  serviceRoleKey: string;
}

function readNodeEnv(name: string): string | undefined {
  if (typeof process !== 'undefined' && process.env) {
    const val = process.env[name];
    return val && val.trim().length > 0 ? val.trim() : undefined;
  }
  return undefined;
}

function readViteEnv(name: string): string | undefined {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
  const val = metaEnv?.[name] ?? readNodeEnv(name);
  return val && val.trim().length > 0 ? val.trim() : undefined;
}

/**
 * Browser-safe Supabase public configuration (anon key only).
 */
export function getSupabasePublicConfig(): SupabasePublicConfig | null {
  const url = readViteEnv('VITE_SUPABASE_URL') ?? readNodeEnv('SUPABASE_URL');
  const anonKey = readViteEnv('VITE_SUPABASE_ANON_KEY') ?? readNodeEnv('SUPABASE_ANON_KEY');
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

/**
 * Strictly server-only Supabase administration configuration.
 * Blocks execution in browser contexts and never reads VITE_* keys so service_role secrets stay off the client.
 */
export function getSupabaseServerConfig(): SupabaseServerConfig {
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    throw new ConfigurationError(
      'Supabase service_role configuration cannot be accessed from browser/frontend runtime.'
    );
  }

  const url = readNodeEnv('SUPABASE_URL');
  const serviceRoleKey = readNodeEnv('SUPABASE_SERVICE_ROLE_KEY');

  if (!url || !serviceRoleKey) {
    throw new ConfigurationError(
      'Server Supabase configuration missing: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in server environment.'
    );
  }

  return { url, serviceRoleKey };
}

export function isSupabasePublicConfigured(): boolean {
  return getSupabasePublicConfig() !== null;
}
