import { Request } from 'express';
import { ActorContext, UserProfile } from '../types/contracts';

export interface AuthenticatedRequest extends Request {
  actor?: ActorContext;
  userProfile?: UserProfile;
  tokenId?: string;
  authTransport?: 'bearer' | 'cookie';
}
