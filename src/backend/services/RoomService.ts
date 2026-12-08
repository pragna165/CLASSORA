import { Building, Room } from '../../types';
import { ConflictError, DuplicateResourceError, NotFoundError } from '../errors/BackendError';
import {
  IBuildingRepository,
  IRoomRepository,
  ITimetableRepository,
} from '../repositories/interfaces';
import {
  ActorContext,
  CreateRoomRequest,
  ListRoomsFilter,
  UpdateBuildingRequest,
  UpdateRoomRequest,
} from '../types/contracts';
import {
  assertActor,
  assertAdminActor,
  validateBuildingFloor,
  validateCreateRoomInput,
  validateUpdateBuildingInput,
  validateUpdateRoomInput,
} from '../validation/validators';
import { ActivityLogService } from './ActivityLogService';
import { NotificationService } from './NotificationService';

/**
 * Module 1: Room & Building Management Service (requires DB repository).
 */
export class RoomService {
  constructor(
    private readonly buildings: IBuildingRepository,
    private readonly rooms: IRoomRepository,
    private readonly timetable: ITimetableRepository,
    private readonly notifications: NotificationService,
    private readonly activityLogs: ActivityLogService
  ) {}

  async listBuildings(actor: ActorContext): Promise<Building[]> {
    assertActor(actor);
    return this.buildings.findAll();
  }

  async updateBuilding(request: UpdateBuildingRequest, actor: ActorContext): Promise<Building> {
    const admin = assertAdminActor(actor);
    validateUpdateBuildingInput(request);

    const existing = await this.buildings.findById(request.id);
    if (!existing) {
      throw new NotFoundError(`Building ${request.id} not found.`);
    }

    const updated = await this.buildings.update({
      ...existing,
      fullName: request.fullName.trim(),
      description: request.description.trim(),
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'UPDATED_BUILDING',
      targetType: 'BUILDING',
      targetId: updated.id,
      targetLabel: updated.code,
      details: `Updated building metadata for ${updated.code} (${updated.fullName}).`,
    });

    return updated;
  }

  async listRooms(actor: ActorContext, filter?: ListRoomsFilter): Promise<Room[]> {
    assertActor(actor);
    return this.rooms.findAll(filter);
  }

  async getRoomById(id: string, actor: ActorContext): Promise<Room> {
    assertActor(actor);
    const room = await this.rooms.findById(id);
    if (!room) {
      throw new NotFoundError(`Room ${id} not found.`);
    }
    return room;
  }

  async createRoom(request: CreateRoomRequest, actor: ActorContext): Promise<Room> {
    const admin = assertAdminActor(actor);
    validateCreateRoomInput(request);

    const normalizedCode = request.code.trim().toUpperCase();
    const duplicate = await this.rooms.findByCode(normalizedCode);
    if (duplicate) {
      throw new DuplicateResourceError(`Room code "${normalizedCode}" already exists.`);
    }

    const building = await this.buildings.findById(request.buildingId);
    if (!building) {
      throw new NotFoundError(`Building ${request.buildingId} not found.`);
    }

    const floorLabel = validateBuildingFloor(building, request.floorNumber);

    const created = await this.rooms.create({
      code: normalizedCode,
      name: request.name.trim(),
      buildingId: building.id,
      buildingCode: building.code,
      floorNumber: request.floorNumber,
      floorLabel,
      roomType: request.roomType,
      isActive: request.isActive ?? true,
      timetableConfigured: request.timetableConfigured ?? false,
      capacity: request.capacity,
      equipment: request.equipment?.map((e) => e.trim()).filter(Boolean),
      notes: request.notes?.trim() || undefined,
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'CREATED_ROOM',
      targetType: 'ROOM',
      targetId: created.id,
      targetLabel: created.code,
      details: `Added ${created.code} (${created.name}) on ${created.floorLabel} in ${created.buildingCode}.`,
    });

    return created;
  }

  async updateRoom(request: UpdateRoomRequest, actor: ActorContext): Promise<Room> {
    const admin = assertAdminActor(actor);
    validateUpdateRoomInput(request);

    const existing = await this.rooms.findById(request.id);
    if (!existing) {
      throw new NotFoundError(`Room ${request.id} not found.`);
    }

    const nextCode = request.code !== undefined ? request.code.trim().toUpperCase() : existing.code;
    if (nextCode.toLowerCase() !== existing.code.trim().toLowerCase()) {
      const collision = await this.rooms.findByCode(nextCode);
      if (collision && collision.id !== existing.id) {
        throw new DuplicateResourceError(`Room code "${nextCode}" is already assigned to another room.`);
      }
    }

    const targetBuildingId = request.buildingId ?? existing.buildingId;
    const building = await this.buildings.findById(targetBuildingId);
    if (!building) {
      throw new NotFoundError(`Building ${targetBuildingId} not found.`);
    }

    const nextFloorNumber = request.floorNumber ?? existing.floorNumber;
    const floorLabel = validateBuildingFloor(building, nextFloorNumber);

    const nextRoom: Room = {
      ...existing,
      code: nextCode,
      name: request.name !== undefined ? request.name.trim() : existing.name,
      buildingId: building.id,
      buildingCode: building.code,
      floorNumber: nextFloorNumber,
      floorLabel,
      roomType: request.roomType ?? existing.roomType,
      isActive: request.isActive ?? existing.isActive,
      timetableConfigured: request.timetableConfigured ?? existing.timetableConfigured,
      capacity: request.capacity === null ? undefined : (request.capacity ?? existing.capacity),
      equipment:
        request.equipment === null
          ? undefined
          : (request.equipment?.map((e) => e.trim()).filter(Boolean) ?? existing.equipment),
      notes: request.notes === null ? undefined : (request.notes?.trim() ?? existing.notes),
    };

    const updated = await this.rooms.update(nextRoom);

    if (existing.isActive !== updated.isActive) {
      const affectedEvents = await this.timetable.findAll({ roomId: updated.id });
      await this.notifications.notifyRoomStatusChange({
        roomCode: updated.code,
        roomId: updated.id,
        isActive: updated.isActive,
        affectedEvents,
      });
    }

    await this.activityLogs.record({
      actor: admin,
      action: 'UPDATED_ROOM',
      targetType: 'ROOM',
      targetId: updated.id,
      targetLabel: updated.code,
      details: `Updated room ${updated.code} (${updated.name}, ${updated.roomType}, Active: ${updated.isActive}).`,
    });

    return updated;
  }

  async deactivateRoom(roomId: string, actor: ActorContext): Promise<Room> {
    return this.updateRoom({ id: roomId, isActive: false }, actor);
  }

  async activateRoom(roomId: string, actor: ActorContext): Promise<Room> {
    return this.updateRoom({ id: roomId, isActive: true }, actor);
  }

  async deleteRoom(roomId: string, actor: ActorContext): Promise<void> {
    const admin = assertAdminActor(actor);
    const existing = await this.rooms.findById(roomId);
    if (!existing) {
      throw new NotFoundError(`Room ${roomId} not found.`);
    }

    const scheduled = await this.timetable.findAll({ roomId });
    if (scheduled.length > 0) {
      throw new ConflictError(
        `Cannot delete room ${existing.code} while ${scheduled.length} timetable event(s) reference it. Reassign or remove scheduled events first, or deactivate the room instead.`
      );
    }

    await this.rooms.delete(roomId);

    await this.activityLogs.record({
      actor: admin,
      action: 'DELETED_ROOM',
      targetType: 'ROOM',
      targetId: existing.id,
      targetLabel: existing.code,
      details: `Deleted room ${existing.code} (${existing.name}) from ${existing.buildingCode}.`,
    });
  }
}
