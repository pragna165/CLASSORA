import React, { useMemo, useState } from 'react';
import { Building2, Layers } from 'lucide-react';
import { StatusIndicator } from '../components/StatusIndicator';
import { useClassora } from '../context/ClassoraContext';
import { COLLEGE_PERIODS, ROOM_TYPE_LABELS, WORKING_DAYS } from '../data/seedData';
import { evaluateRoomAvailability } from '../services/availabilityEngine';
import { DayOfWeek } from '../types';

export function BuildingExplorerPage() {
  const { db, openRoomModal, currentUser, updateBuildingDescription } = useClassora();
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>(db.buildings[0]?.id ?? 'bld-svb');
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('MONDAY');
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('P3');
  const [editingBuilding, setEditingBuilding] = useState(false);
  const [bldFullName, setBldFullName] = useState('');
  const [bldDesc, setBldDesc] = useState('');

  const activeBuilding =
    db.buildings.find((b) => b.id === selectedBuildingId) ?? db.buildings[0];
  const activePeriod =
    COLLEGE_PERIODS.find((p) => p.id === selectedPeriodId) ?? COLLEGE_PERIODS[3];

  const buildingResults = useMemo(() => {
    const rooms = db.rooms.filter((r) => r.buildingId === activeBuilding.id);
    return rooms.map((room) =>
      evaluateRoomAvailability(room, db.timetableEvents, {
        day: selectedDay,
        startTime: activePeriod.startTime,
        endTime: activePeriod.endTime,
      })
    );
  }, [activeBuilding.id, activePeriod.endTime, activePeriod.startTime, db.rooms, db.timetableEvents, selectedDay]);

  const startEditBuilding = () => {
    setBldFullName(activeBuilding.fullName);
    setBldDesc(activeBuilding.description);
    setEditingBuilding(true);
  };

  const saveEditBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateBuildingDescription(activeBuilding.id, bldFullName, bldDesc);
    if (res.ok) {
      setEditingBuilding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
            Interactive Building & Floor Explorer
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Inspect floor-by-floor room status across SVB and SMVB blocks. Click any room for full timetable details.
          </p>
        </div>

        {/* Building Switcher */}
        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg self-start">
          {db.buildings.map((bld) => {
            const count = db.rooms.filter((r) => r.buildingId === bld.id).length;
            return (
              <button
                key={bld.id}
                type="button"
                onClick={() => {
                  setSelectedBuildingId(bld.id);
                  setEditingBuilding(false);
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  selectedBuildingId === bld.id
                    ? 'bg-[#101828] text-white'
                    : 'text-slate-600 hover:text-[#101828]'
                }`}
              >
                {bld.code} Block ({count} rooms)
              </button>
            );
          })}
        </div>
      </div>

      {/* Building Metadata + Time Slot Selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#2563EB]" />
            <span className="font-display font-bold text-[#101828]">
              {activeBuilding.fullName}
            </span>
            <span className="text-xs text-slate-500 font-mono">
              · {activeBuilding.floorsCount} Floors
            </span>
          </div>
          {!editingBuilding ? (
            <div className="flex items-center gap-3">
              <p className="text-xs text-slate-600">{activeBuilding.description}</p>
              {currentUser?.role === 'ADMIN' && (
                <button
                  type="button"
                  onClick={startEditBuilding}
                  className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                >
                  Edit Info
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={saveEditBuilding} className="mt-2 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={bldFullName}
                onChange={(e) => setBldFullName(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
              />
              <input
                type="text"
                value={bldDesc}
                onChange={(e) => setBldDesc(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#2563EB] rounded-md"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setEditingBuilding(false)}
                className="px-3 py-1.5 text-xs text-slate-600 bg-slate-100 rounded-md"
              >
                Cancel
              </button>
            </form>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={selectedDay}
            onChange={(e) => setSelectedDay(e.target.value as DayOfWeek)}
            className="px-3 py-2 text-xs font-medium bg-[#F7F8FC] border border-slate-200 rounded-lg"
          >
            {WORKING_DAYS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
          <select
            value={selectedPeriodId}
            onChange={(e) => setSelectedPeriodId(e.target.value)}
            className="px-3 py-2 text-xs font-mono bg-[#F7F8FC] border border-slate-200 rounded-lg"
          >
            {COLLEGE_PERIODS.filter((p) => !p.isBreak).map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Color Legend */}
      <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600 px-1">
        <StatusIndicator status="AVAILABLE" />
        <StatusIndicator status="OCCUPIED" />
        <StatusIndicator status="NOT_CONFIGURED" />
        <StatusIndicator status="INACTIVE" />
      </div>

      {/* Floor-by-Floor Grid */}
      <div className="space-y-5">
        {activeBuilding.floorLabels.map((floorLabel, floorIndex) => {
          const floorRooms = buildingResults.filter(
            (res) => res.room.floorNumber === floorIndex
          );

          return (
            <section
              key={floorLabel}
              className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
            >
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#2563EB]" />
                  <h3 className="font-display text-base font-bold text-[#101828]">
                    {activeBuilding.code} · {floorLabel}
                  </h3>
                </div>
                <span className="font-mono tabular-nums text-xs text-slate-500">
                  {floorRooms.length} rooms
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
                {floorRooms.map((res) => {
                  const cardTone =
                    res.status === 'AVAILABLE'
                      ? 'border-emerald-200 bg-emerald-50/30 hover:border-emerald-400'
                      : res.status === 'OCCUPIED'
                        ? 'border-red-200 bg-red-50/30 hover:border-red-400'
                        : res.status === 'NOT_CONFIGURED'
                          ? 'border-amber-200 bg-amber-50/30 hover:border-amber-400'
                          : 'border-slate-200 bg-slate-100/70 hover:border-slate-300';

                  return (
                    <button
                      key={res.room.id}
                      type="button"
                      onClick={() => openRoomModal(res.room.id)}
                      className={`text-left border rounded-xl p-4 transition-colors flex flex-col justify-between gap-3 ${cardTone}`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-sm font-bold text-[#101828]">
                            {res.room.code}
                          </span>
                          <StatusIndicator status={res.status} compact />
                        </div>
                        <div className="text-xs font-medium text-slate-700 mt-1">
                          {res.room.name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {ROOM_TYPE_LABELS[res.room.roomType] ?? res.room.roomType}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-200/60 text-[11px]">
                        {res.status === 'OCCUPIED' && res.overlappingEvents[0] ? (
                          <span className="text-[#DC2626] font-medium block truncate">
                            {res.overlappingEvents[0].sectionName} · {res.overlappingEvents[0].subjectName}
                          </span>
                        ) : res.status === 'AVAILABLE' ? (
                          <span className="text-[#16A34A] font-medium">Open in {activePeriod.id}</span>
                        ) : res.status === 'NOT_CONFIGURED' ? (
                          <span className="text-[#D97706]">Not configured</span>
                        ) : (
                          <span className="text-slate-500">Inactive</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
