import React, { useMemo, useState } from 'react';
import { DoorOpen, Edit2, Plus, Power, Search, X } from 'lucide-react';
import { useClassora } from '../context/ClassoraContext';
import { ROOM_TYPE_LABELS } from '../data/seedData';
import { Room, RoomType } from '../types';

export function RoomManagementPage() {
  const { db, addRoom, updateRoom, toggleRoomActive, openRoomModal } = useClassora();

  const [buildingFilter, setBuildingFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showForm, setShowForm] = useState<boolean>(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);

  // Form fields
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [buildingId, setBuildingId] = useState(db.buildings[0]?.id ?? 'bld-svb');
  const [floorNumber, setFloorNumber] = useState<number>(0);
  const [roomType, setRoomType] = useState<RoomType>('CLASSROOM');
  const [capacity, setCapacity] = useState<string>('');
  const [equipmentStr, setEquipmentStr] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [timetableConfigured, setTimetableConfigured] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const selectedBuilding =
    db.buildings.find((b) => b.id === buildingId) ?? db.buildings[0];

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.rooms.filter((r) => {
      if (buildingFilter !== 'ALL' && r.buildingCode !== buildingFilter) return false;
      if (q && !`${r.code} ${r.name} ${r.floorLabel}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [buildingFilter, db.rooms, searchQuery]);

  const openAdd = () => {
    setEditingRoom(null);
    setCode('');
    setName('');
    setBuildingId(db.buildings[0]?.id ?? 'bld-svb');
    setFloorNumber(0);
    setRoomType('CLASSROOM');
    setCapacity('');
    setEquipmentStr('');
    setNotes('');
    setTimetableConfigured(false);
    setError(null);
    setShowForm(true);
  };

  const openEdit = (room: Room) => {
    setEditingRoom(room);
    setCode(room.code);
    setName(room.name);
    setBuildingId(room.buildingId);
    setFloorNumber(room.floorNumber);
    setRoomType(room.roomType);
    setCapacity(room.capacity !== undefined ? String(room.capacity) : '');
    setEquipmentStr(room.equipment ? room.equipment.join(', ') : '');
    setNotes(room.notes ?? '');
    setTimetableConfigured(room.timetableConfigured);
    setError(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const bld = db.buildings.find((b) => b.id === buildingId);
    if (!bld) return;

    const floorLabel =
      bld.floorLabels[floorNumber] ??
      (floorNumber === 0 ? 'Ground Floor' : `Floor ${floorNumber}`);
    const parsedCap = capacity.trim() ? Number(capacity) : undefined;
    const parsedEq = equipmentStr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingRoom) {
      const res = await updateRoom({
        ...editingRoom,
        code: code.trim(),
        name: name.trim(),
        buildingId: bld.id,
        buildingCode: bld.code,
        floorNumber,
        floorLabel,
        roomType,
        capacity: parsedCap,
        equipment: parsedEq.length > 0 ? parsedEq : undefined,
        notes: notes.trim() || undefined,
        timetableConfigured,
      });
      if (!res.ok) {
        setError(res.error ?? 'Could not update room.');
        return;
      }
    } else {
      const res = await addRoom({
        code: code.trim(),
        name: name.trim(),
        buildingId: bld.id,
        buildingCode: bld.code,
        floorNumber,
        floorLabel,
        roomType,
        isActive: true,
        timetableConfigured,
        capacity: parsedCap,
        equipment: parsedEq.length > 0 ? parsedEq : undefined,
        notes: notes.trim() || undefined,
      });
      if (!res.ok) {
        setError(res.error ?? 'Could not add room.');
        return;
      }
    }
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
            Room Inventory Management
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Manage all {db.rooms.length} campus rooms across SVB and SMVB, configure optional capacity/equipment, or deactivate rooms.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap self-start"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Room</span>
        </button>
      </div>

      {/* Add / Edit Drawer Panel */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-display text-base font-bold text-[#101828]">
              {editingRoom ? `Edit ${editingRoom.code}` : 'Add Campus Room'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-slate-400 hover:text-[#101828]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Room Code</label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. SVB 013"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Room Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Classroom / C.R."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Building</label>
              <select
                value={buildingId}
                onChange={(e) => {
                  setBuildingId(e.target.value);
                  setFloorNumber(0);
                }}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              >
                {db.buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} Block
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Floor</label>
              <select
                value={floorNumber}
                onChange={(e) => setFloorNumber(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              >
                {selectedBuilding.floorLabels.map((lbl, idx) => (
                  <option key={lbl} value={idx}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Room Type</label>
              <select
                value={roomType}
                onChange={(e) => setRoomType(e.target.value as RoomType)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              >
                {Object.entries(ROOM_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Capacity (Optional)
              </label>
              <input
                type="number"
                min={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder="Leave blank if unconfigured"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Equipment (Optional, comma-separated)
              </label>
              <input
                type="text"
                value={equipmentStr}
                onChange={(e) => setEquipmentStr(e.target.value)}
                placeholder="e.g. Projector, Smart Board"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional administrative note"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 pt-4">
              <input
                type="checkbox"
                checked={timetableConfigured}
                onChange={(e) => setTimetableConfigured(e.target.checked)}
              />
              <span>Mark room timetable as configured / verified</span>
            </label>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-[#DC2626]">
              {error}
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
            >
              {editingRoom ? 'Save Room Changes' : 'Create Room'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg self-start">
          {['ALL', 'SVB', 'SMVB'].map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBuildingFilter(b)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                buildingFilter === b
                  ? 'bg-[#101828] text-white'
                  : 'text-slate-600 hover:text-[#101828]'
              }`}
            >
              {b === 'ALL' ? `All (${db.rooms.length})` : `${b} (${db.rooms.filter((r) => r.buildingCode === b).length})`}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by code, name, or floor..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          />
        </div>
      </div>

      {/* Rooms Table */}
      {actionError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-[#DC2626]">
          {actionError}
        </div>
      )}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 font-semibold text-slate-500">
                <th className="py-3 px-4">Room Code</th>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Block & Floor</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Capacity / Equipment</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRooms.map((room) => (
                <tr key={room.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-mono font-bold text-[#101828] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openRoomModal(room.id)}
                      className="hover:text-[#2563EB] inline-flex items-center gap-1.5"
                    >
                      <DoorOpen className="w-3.5 h-3.5 text-slate-400" />
                      <span>{room.code}</span>
                    </button>
                  </td>
                  <td className="py-3 px-4 font-medium text-[#101828]">{room.name}</td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                    {room.buildingCode} · {room.floorLabel}
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                    {ROOM_TYPE_LABELS[room.roomType] ?? room.roomType}
                  </td>
                  <td className="py-3 px-4 text-slate-500">
                    {room.capacity !== undefined || (room.equipment && room.equipment.length > 0) ? (
                      <span>
                        {room.capacity !== undefined ? `${room.capacity} seats` : ''}
                        {room.capacity !== undefined && room.equipment?.length ? ' · ' : ''}
                        {room.equipment?.join(', ')}
                      </span>
                    ) : (
                      <span className="text-slate-400">Not configured</span>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      className={`font-semibold ${
                        !room.isActive
                          ? 'text-slate-500'
                          : room.timetableConfigured
                            ? 'text-[#16A34A]'
                            : 'text-[#D97706]'
                      }`}
                    >
                      {!room.isActive
                        ? 'Inactive'
                        : room.timetableConfigured
                          ? 'Active · Configured'
                          : 'Active · Unconfigured'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEdit(room)}
                      className="p-1.5 text-slate-500 hover:text-[#2563EB] rounded"
                      title="Edit room"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setActionError(null);
                        const res = await toggleRoomActive(room.id);
                        if (!res.ok) setActionError(res.error ?? 'Could not change room status.');
                      }}
                      className={`p-1.5 rounded ml-1 ${
                        room.isActive
                          ? 'text-slate-500 hover:text-[#DC2626]'
                          : 'text-[#16A34A] hover:bg-emerald-50'
                      }`}
                      title={room.isActive ? 'Deactivate room' : 'Activate room'}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
