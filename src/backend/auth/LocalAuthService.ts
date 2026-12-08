import { ForbiddenError, UnauthorizedError, ValidationError } from '../errors/BackendError';
import { hashPassword, verifyPassword } from '../local/localDevAuthSeed';
import { IAuthCredentialRepository, IUserProfileRepository } from '../repositories/interfaces';
import { ActivityLogService } from '../services/ActivityLogService';
import { ActorContext, AuthSessionResponse, UserProfile } from '../types/contracts';
import { TokenService } from './TokenService';

/**
 * Local MVP Authentication Service (NOT production-ready Supabase Auth).
 * Uses bcrypt password hashing stored separately from user profiles and HMAC-SHA256 signed Bearer tokens.
 */
export class LocalAuthService {
  constructor(
    private readonly profiles: IUserProfileRepository,
    private readonly credentials: IAuthCredentialRepository,
    private readonly tokens: TokenService,
    private readonly activityLogs: ActivityLogService
  ) {}

  async login(email: string, password: string): Promise<AuthSessionResponse> {
    const normalizedEmail = email?.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      throw new ValidationError('Email and password are required.');
    }

    const profile = await this.profiles.findByEmail(normalizedEmail);
    if (!profile) {
      throw new UnauthorizedError('No account found with that email address.');
    }
    if (!profile.isActive) {
      throw new ForbiddenError('This account has been deactivated by an administrator.');
    }

    const cred = await this.credentials.findByUserId(profile.id);
    if (!cred || !(await verifyPassword(password, cred.passwordHash))) {
      throw new UnauthorizedError('Incorrect password. Please verify your credentials.');
    }

    const signed = this.tokens.sign({
      id: profile.id,
      email: profile.email,
      name: profile.name,
      role: profile.role,
    });

    await this.activityLogs.record({
      actor: {
        userId: profile.id,
        email: profile.email,
        name: profile.name,
        role: profile.role,
      },
      action: 'USER_SIGNED_IN',
      targetType: 'SYSTEM',
      targetId: profile.id,
      targetLabel: profile.email,
      details: `${profile.role} session authenticated via Local MVP Auth.`,
    });

    return {
      token: signed.token,
      user: profile,
      authMode: 'LOCAL_MVP_AUTH',
      expiresAt: signed.expiresAt,
    };
  }

  async resolveActorFromToken(token: string): Promise<{
    actor: ActorContext;
    profile: UserProfile;
    tokenId: string;
    expiresAt: string;
  }> {
    const claims = this.tokens.verify(token);
    const profile = await this.profiles.findById(claims.sub);
    if (!profile || !profile.isActive) {
      throw new UnauthorizedError('Account is no longer active or available.');
    }

    return {
      actor: {
        userId: profile.id,
        email: profile.email,
        name: profile.name,
        role: profile.role,
      },
      profile,
      tokenId: claims.jti,
      expiresAt: new Date(claims.exp * 1000).toISOString(),
    };
  }

  async setUserPassword(userId: string, email: string, plainPassword: string): Promise<void> {
    if (!plainPassword || plainPassword.length < 6) {
      throw new ValidationError('Password must be at least 6 characters.');
    }
    const passwordHash = await hashPassword(plainPassword);
    await this.credentials.upsert({
      userId,
      email: email.trim().toLowerCase(),
      passwordHash,
    });
  }

  logout(tokenId?: string): void {
    if (tokenId) {
      this.tokens.revoke(tokenId);
    }
  }

  requestPasswordRecovery(email: string): { accepted: boolean; message: string } {
    if (!email || !email.trim()) {
      throw new ValidationError('Email address is required.');
    }
    return {
      accepted: true,
      message:
        'Local MVP Authentication is active. Contact your Timetable Administrator to issue or reset a local account password.',
    };
  }
}
