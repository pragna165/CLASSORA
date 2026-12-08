import { ActivityLog } from '../../types';
import { IActivityLogRepository } from '../repositories/interfaces';
import {
  ActivityLogFilter,
  ActorContext,
  RecordActivityRequest,
} from '../types/contracts';
import { assertActor } from '../validation/validators';

/**
 * Module 9: Activity Logging Service (requires DB repository).
 */
export class ActivityLogService {
  constructor(private readonly activityLogs: IActivityLogRepository) {}

  async listLogs(actor: ActorContext, filter?: ActivityLogFilter): Promise<ActivityLog[]> {
    assertActor(actor);
    return this.activityLogs.findAll(filter);
  }

  async record(request: RecordActivityRequest): Promise<ActivityLog> {
    assertActor(request.actor);
    return this.activityLogs.create({
      actorEmail: request.actor.email,
      actorName: request.actor.name,
      action: request.action,
      targetType: request.targetType,
      targetLabel: request.targetLabel,
      details: request.details,
    });
  }
}
