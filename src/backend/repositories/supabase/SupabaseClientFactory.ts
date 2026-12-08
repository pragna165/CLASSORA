import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getSupabasePublicConfig, getSupabaseServerConfig } from '../../config/supabaseEnv';
import { ConfigurationError } from '../../errors/BackendError';
import { Database } from './database.types';

export type TypedSupabaseClient = SupabaseClient<Database>;

/**
 * Browser-safe Supabase client using public anon key only.
 */
export function createPublicSupabaseClient(): TypedSupabaseClient {
  const cfg = getSupabasePublicConfig();
  if (!cfg) {
    throw new ConfigurationError(
      'Public Supabase client is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  }
  return createClient<Database>(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}

/**
 * Strictly server-side Supabase administrative client using SUPABASE_SERVICE_ROLE_KEY.
 * Throws ConfigurationError if called in a browser runtime.
 */
export function createServerAdminSupabaseClient(): TypedSupabaseClient {
  const cfg = getSupabaseServerConfig();
  return createClient<Database>(cfg.url, cfg.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
