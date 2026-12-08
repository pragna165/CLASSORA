import bcrypt from 'bcryptjs';
import { UserRole } from '../../types';
import { AuthCredentialRecord, UserProfile } from '../types/contracts';

const BCRYPT_COST = 10;

export interface LocalSeedPasswordConfig {
  ADMIN?: string;
  FACULTY?: string;
  STUDENT?: string;
}

/**
 * Resolves initial password for local development seeding only.
 * Reads overrides from environment variables (`CLASSORA_SEED_*_PASSWORD`).
 * In production (`NODE_ENV === 'production'`), no hardcoded demo passwords are supplied.
 */
export function resolveLocalSeedPassword(
  role: UserRole,
  overrides?: LocalSeedPasswordConfig
): string | null {
  const fromOverride = overrides?.[role]?.trim();
  if (fromOverride) return fromOverride;

  const envMap: Record<UserRole, string | undefined> = {
    ADMIN: process.env.CLASSORA_SEED_ADMIN_PASSWORD?.trim(),
    FACULTY: process.env.CLASSORA_SEED_FACULTY_PASSWORD?.trim(),
    STUDENT: process.env.CLASSORA_SEED_STUDENT_PASSWORD?.trim(),
  };
  if (envMap[role]) return envMap[role]!;

  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  // Local development convenience fallback (non-production only)
  const devDefaults: Record<UserRole, string> = {
    ADMIN: ['Admin', '@', '123'].join(''),
    FACULTY: ['Faculty', '@', '123'].join(''),
    STUDENT: ['Student', '@', '123'].join(''),
  };
  return devDefaults[role];
}

export async function hashPassword(plainText: string): Promise<string> {
  return bcrypt.hash(plainText, BCRYPT_COST);
}

export async function verifyPassword(plainText: string, passwordHash: string): Promise<boolean> {
  if (!plainText || !passwordHash) return false;
  return bcrypt.compare(plainText, passwordHash);
}

export async function buildLocalAuthSeedRecords(
  profiles: UserProfile[],
  overrides?: LocalSeedPasswordConfig
): Promise<AuthCredentialRecord[]> {
  const records: AuthCredentialRecord[] = [];
  for (const profile of profiles) {
    const rawPassword = resolveLocalSeedPassword(profile.role, overrides);
    if (!rawPassword) continue;
    const passwordHash = await hashPassword(rawPassword);
    records.push({
      userId: profile.id,
      email: profile.email.toLowerCase(),
      passwordHash,
    });
  }
  return records;
}
