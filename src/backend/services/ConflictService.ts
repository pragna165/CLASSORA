import {
  detectBackendConflicts,
  summarizeConflictCounts,
  validateCandidateWithConflicts,
} from '../domain/conflictDomain';
import { IRoomRepository, ITimetableRepository } from '../repositories/interfaces';
import {
  ActorContext,
  CandidateValidationRequest,
  CandidateValidationResponse,
  ConflictAuditResponse,
} from '../types/contracts';
import { assertActor, assertActorHasAnyRole } from '../validation/validators';

/**
 * Module 4: Conflict Detection Service (requires DB repository to read rooms/events;
 * delegates detection to pure `conflictDomain`).
 */
export class ConflictService {
  constructor(
    private readonly rooms: IRoomRepository,
    private readonly timetable: ITimetableRepository
  ) {}

  async auditAllConflicts(actor: ActorContext): Promise<ConflictAuditResponse> {
    assertActorHasAnyRole(actor, ['ADMIN', 'FACULTY']);
    const [rooms, events] = await Promise.all([
      this.rooms.findAll(),
      this.timetable.findAll(),
    ]);
    const conflicts = detectBackendConflicts(events, rooms);
    return {
      totalConflicts: conflicts.length,
      byType: summarizeConflictCounts(conflicts),
      conflicts,
    };
  }

  async validateCandidate(
    request: CandidateValidationRequest,
    actor: ActorContext
  ): Promise<CandidateValidationResponse> {
    assertActor(actor);
    const [rooms, events] = await Promise.all([
      this.rooms.findAll(),
      this.timetable.findAll(),
    ]);
    return validateCandidateWithConflicts(
      request.candidate,
      events,
      rooms,
      request.excludeEventId
    );
  }
}
