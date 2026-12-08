import React, { useMemo, useState } from 'react';
import { Building2, Layers, MapPin } from 'lucide-react';
import { StatusIndicator } from '../../components/StatusIndicator';
import { useClassora } from '../../context/ClassoraContext';
import { COLLEGE_PERIODS, ROOM_TYPE_LABELS, WORKING_DAYS } from '../../data/seedData';
import { evaluateRoomAvailability } from '../../services/availabilityEngine';
import { getActiveSearchWindow, getSectionTimetable } from '../../services/studentSchedule';
import { DayOfWeek } from '../../types';

export function StudentRoomExplorerPage() {
  const { db, currentUser, openRoomModal } = useClassora();
  const initialWindow = useMemo(() => getActiveSearchWindow(), []);

  const [selectedBuildingId, setSelectedBuildingId] = useState<string>(db.buildings[0]?.id ?? 'bld-svb');
  const [selectedFloorFilter, setSelectedFloorFilter] = useState<number | 'ALL'>('ALL');
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(initialWindow.day);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('P3');
  const [highlightMyRooms, setHighlightMyRooms] = useState<boolean>(true);

  const activeBuilding =
    db.buildings.find((b) => b.id === selectedBuildingId) ?? db.buildings[0];
  const activePeriod =
    COLLEGE_PERIODS.find((p) => p.id === selectedPeriodId) ?? COLLEGE_PERIODS[3];

  const mySectionRoomIds = useMemo(() => {
    const events = getSectionTimetable(db.timetableEvents, currentUser?.sectionId);
    return new Set(events.map((e) => e.roomId));
  }, [currentUser?.sectionId, db.timetableEvents]);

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

  const floorsToShow = useMemo(() => {
    return activeBuilding.floorLabels
      .map((label, index) => ({ label, index }))
      .filter((f) => selectedFloorFilter === 'ALL' || f.index === selectedFloorFilter);
  }, [activeBuilding.floorLabels, selectedFloorFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
            Campus Room Explorer
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Browse SVB and SMVB floor plans, check live room statuses, and locate classrooms from your timetable.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg self-start">
          {db.buildings.map((bld) => {
            const count = db.rooms.filter((r) => r.buildingId === bld.id).length;
            return (
              <button
                key={bld.id}
                type="button"
                onClick={() => {
                  setSelectedBuildingId(bld.id);
                  setSelectedFloorFilter('ALL');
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

      {/* Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F7F8FC] border border-slate-200 rounded-lg">
            <button
              type="button"
              onClick={() => setSelectedFloorFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                selectedFloorFilter === 'ALL'
                  ? 'bg-white text-[#101828] shadow-sm'
                  : 'text-slate-600 hover:text-[#101828]'
              }`}
            >
              All Floors
            </button>
            {activeBuilding.floorLabels.map((lbl, idx) => (
              <button
                key={lbl}
                type="button"
                onClick={() => setSelectedFloorFilter(idx)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  selectedFloorFilter === idx
                    ? 'bg-white text-[#101828] shadow-sm'
                    : 'text-slate-600 hover:text-[#101828]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {mySectionRoomIds.size > 0 && (
            <button
              type="button"
              onClick={() => setHighlightMyRooms((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                highlightMyRooms
                  ? 'bg-blue-50 border-[#2563EB] text-[#2563EB]'
                  : 'bg-white border-slate-200 text-slate-600 hover:text-[#101828]'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>My Timetable Rooms ({mySectionRoomIds.size})</span>
            </button>
          )}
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

      {/* Status Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-1">
        <div className="flex flex-wrap items-center gap-5">
          <StatusIndicator status="AVAILABLE" />
          <StatusIndicator status="OCCUPIED" />
          <StatusIndicator status="NOT_CONFIGURED" />
          <StatusIndicator status="INACTIVE" />
        </div>
        <span className="text-xs text-slate-500 inline-flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5" />
          <span>{activeBuilding.description}</span>
        </span>
      </div>

      {/* Floor Map Sections */}
      <div className="space-y-5">
        {floorsToShow.map((floor) => {
          const floorRooms = buildingResults.filter(
            (res) => res.room.floorNumber === floor.index
          );

          return (
            <section
              key={floor.label}
              className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
            >
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#2563EB]" />
                  <h3 className="font-display text-base font-bold text-[#101828]">
                    {activeBuilding.code} · {floor.label}
                  </h3>
                </div>
                <span className="font-mono tabular-nums text-xs text-slate-500">
                  {floorRooms.length} rooms
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
                {floorRooms.map((res) => {
                  const isMyRoom = highlightMyRooms && mySectionRoomIds.has(res.room.id);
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
                      className={`text-left border rounded-xl p-4 transition-colors flex flex-col justify-between gap-3 ${cardTone} ${
                        isMyRoom ? 'ring-2 ring-[#2563EB]/40' : ''
                      }`}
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
                        {isMyRoom && (
                          <div className="mt-1.5 text-[11px] font-semibold text-[#2563EB] inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            <span>In your timetable</span>
                          </div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-200/60 text-[11px]">
                        {res.status === 'OCCUPIED' && res.overlappingEvents[0] ? (
                          <span className="text-[#DC2626] font-medium block truncate">
                            {res.overlappingEvents[0].sectionName} · {res.overlappingEvents[0].subjectName}
                          </span>
                        ) : res.status === 'AVAILABLE' ? (
                          <span className="text-[#16A34A] font-medium">Free in {activePeriod.id}</span>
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
