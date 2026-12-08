import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  DoorOpen,
  FileUp,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useClassora } from '../context/ClassoraContext';
import { COLLEGE_PERIODS, WORKING_DAYS } from '../data/seedData';
import {
  calculateCompletenessStats,
  calculateRoomUtilization,
  searchRoomsAvailability,
} from '../services/availabilityEngine';
import { DayOfWeek } from '../types';

export function AdminDashboard() {
  const { db, conflicts, setCurrentPage, resetDemoData } = useClassora();
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('MONDAY');
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('P3');
  const [confirmReset, setConfirmReset] = useState(false);

  const activePeriod =
    COLLEGE_PERIODS.find((p) => p.id === selectedPeriodId) ?? COLLEGE_PERIODS[3];

  const totalFloors = db.buildings.reduce((sum, b) => sum + b.floorsCount, 0);

  const slotAvailability = useMemo(
    () =>
      searchRoomsAvailability(db.rooms, db.timetableEvents, {
        day: selectedDay,
        startTime: activePeriod.startTime,
        endTime: activePeriod.endTime,
      }),
    [activePeriod.endTime, activePeriod.startTime, db.rooms, db.timetableEvents, selectedDay]
  );

  const availableNowCount = slotAvailability.filter((r) => r.status === 'AVAILABLE').length;
  const occupiedNowCount = slotAvailability.filter((r) => r.status === 'OCCUPIED').length;

  const completeness = useMemo(
    () => calculateCompletenessStats(db.rooms, db.sections, db.timetableEvents),
    [db.rooms, db.sections, db.timetableEvents]
  );

  const utilizationRows = useMemo(
    () => calculateRoomUtilization(db.rooms, db.timetableEvents),
    [db.rooms, db.timetableEvents]
  );

  const topUtilized = useMemo(
    () =>
      [...utilizationRows]
        .sort((a, b) => b.utilizationPercent - a.utilizationPercent)
        .slice(0, 6),
    [utilizationRows]
  );

  const dailyOccupancy = useMemo(() => {
    const activeRoomsCount = Math.max(1, db.rooms.filter((r) => r.isActive).length);
    return WORKING_DAYS.map((d) => {
      const dayEvents = db.timetableEvents.filter((e) => e.day === d.id);
      const uniqueRooms = new Set(dayEvents.map((e) => e.roomId)).size;
      const pct = Math.round((uniqueRooms / activeRoomsCount) * 100);
      return { day: d.short, eventsCount: dayEvents.length, uniqueRooms, pct };
    });
  }, [db.rooms, db.timetableEvents]);

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
            Campus Space & Timetable Overview
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            All metrics are computed live from stored rooms, sections, and timetable events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCurrentPage('timetable-management')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Edit Timetable</span>
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage('timetable-import')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#101828] bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>Import .DOCX</span>
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage('availability-search')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#101828] bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Check Free Rooms</span>
          </button>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-[#DC2626] bg-white border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo Data</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-lg">
              <span className="text-xs font-medium text-[#DC2626]">Restore defaults?</span>
              <button
                type="button"
                onClick={async () => {
                  await resetDemoData();
                  setConfirmReset(false);
                }}
                className="px-2 py-0.5 text-xs font-semibold bg-[#DC2626] text-white rounded"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-0.5 text-xs text-slate-600 hover:text-[#101828]"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Primary KPI Grid (8 real metrics) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Rooms</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#101828]">
            {db.rooms.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {db.rooms.filter((r) => r.isActive).length} active · {completeness.inactiveRoomsCount} inactive
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Buildings & Floors</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#101828]">
            {db.buildings.length} / {totalFloors}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            SVB (4 floors) · SMVB (3 floors)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Course Categories</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#101828]">
            {db.courses.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {db.sections.length} registered sections
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Timetable Conflicts</div>
          <div
            className={`mt-2 font-mono tabular-nums text-2xl font-bold ${
              conflicts.length > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
            }`}
          >
            {conflicts.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {conflicts.length === 0 ? 'Zero double-bookings' : 'Requires resolution'}
          </div>
        </div>
      </div>

      {/* Live Snapshot Selector + Slot Status Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="font-display text-base font-bold text-[#101828]">
              Live Slot Availability Snapshot
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Inspect room occupancy for any working day and period
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value as DayOfWeek)}
              className="px-3 py-1.5 text-xs font-medium bg-[#F7F8FC] border border-slate-200 rounded-lg"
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
              className="px-3 py-1.5 text-xs font-mono bg-[#F7F8FC] border border-slate-200 rounded-lg"
            >
              {COLLEGE_PERIODS.filter((p) => !p.isBreak).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-lg bg-emerald-50/50 border border-emerald-200/80">
            <div className="text-xs font-semibold text-[#16A34A]">Available Rooms</div>
            <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-[#101828]">
              {availableNowCount}
            </div>
            <div className="text-xs text-slate-600 mt-0.5">
              Confirmed free during {activePeriod.shortLabel}
            </div>
          </div>
          <div className="p-4 rounded-lg bg-red-50/50 border border-red-200/80">
            <div className="text-xs font-semibold text-[#DC2626]">Occupied Rooms</div>
            <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-[#101828]">
              {occupiedNowCount}
            </div>
            <div className="text-xs text-slate-600 mt-0.5">
              Classes or labs scheduled in this slot
            </div>
          </div>
          <div className="p-4 rounded-lg bg-amber-50/50 border border-amber-200/80">
            <div className="text-xs font-semibold text-[#D97706]">Unconfigured Schedules</div>
            <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-[#101828]">
              {completeness.unconfiguredRoomsCount}
            </div>
            <div className="text-xs text-slate-600 mt-0.5">
              Rooms awaiting timetable import or setup
            </div>
          </div>
        </div>
      </div>

      {/* Building & Floor Distribution + Utilization Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Building & Floor-Wise Room Distribution */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#101828] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#2563EB]" />
              <span>Building & Floor Distribution</span>
            </h3>
            <button
              type="button"
              onClick={() => setCurrentPage('building-explorer')}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Open Explorer
            </button>
          </div>

          <div className="space-y-5">
            {db.buildings.map((bld) => {
              const bRooms = db.rooms.filter((r) => r.buildingId === bld.id);
              return (
                <div key={bld.id} className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#101828]">
                    <span>{bld.fullName}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {bRooms.length} rooms ({Math.round((bRooms.length / Math.max(1, db.rooms.length)) * 100)}%)
                    </span>
                  </div>
                  <div className="space-y-2">
                    {bld.floorLabels.map((flLabel, fIdx) => {
                      const fRooms = bRooms.filter((r) => r.floorNumber === fIdx);
                      const widthPct = Math.round((fRooms.length / 6) * 100);
                      return (
                        <div key={flLabel} className="grid grid-cols-12 items-center gap-3 text-xs">
                          <span className="col-span-4 text-slate-600 truncate">{flLabel}</span>
                          <div className="col-span-6 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#2563EB] rounded-full"
                              style={{ width: `${Math.min(100, widthPct)}%` }}
                            />
                          </div>
                          <span className="col-span-2 text-right font-mono tabular-nums text-slate-700 font-medium">
                            {fRooms.length}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Daily Occupancy & Weekly Room Utilization */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-base font-bold text-[#101828]">
                Daily Occupancy Overview (Mon–Fri)
              </h3>
              <button
                type="button"
                onClick={() => setCurrentPage('analytics-reports')}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Full Analytics
              </button>
            </div>
            <div className="grid grid-cols-5 gap-3 pt-2">
              {dailyOccupancy.map((d) => (
                <div key={d.day} className="flex flex-col items-center">
                  <div className="w-full h-24 bg-slate-100 rounded-lg flex items-end overflow-hidden p-1">
                    <div
                      className="w-full bg-[#7C3AED] rounded"
                      style={{ height: `${Math.max(8, d.pct)}%` }}
                    />
                  </div>
                  <div className="mt-2 text-xs font-semibold text-[#101828]">{d.day}</div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500">
                    {d.eventsCount} slots
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h4 className="text-xs font-semibold text-slate-500 mb-3">
              Top Utilized Rooms (Weekly Instructional Hours)
            </h4>
            <div className="space-y-2.5">
              {topUtilized.map((row) => (
                <div key={row.room.id} className="grid grid-cols-12 items-center gap-3 text-xs">
                  <span className="col-span-4 font-mono font-semibold text-[#101828] truncate">
                    {row.room.code}
                  </span>
                  <div className="col-span-6 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#16A34A] rounded-full"
                      style={{ width: `${row.utilizationPercent}%` }}
                    />
                  </div>
                  <span className="col-span-2 text-right font-mono tabular-nums text-slate-600">
                    {row.utilizationPercent}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Administrative Activity + Conflicts Alert */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-bold text-[#101828]">
              Recent Administrative Activity
            </h3>
            <button
              type="button"
              onClick={() => setCurrentPage('activity-history')}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              View Full Log
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {db.activityLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="py-3 flex items-start justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-[#101828]">{log.details}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {log.actorName} · {log.targetLabel}
                  </div>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap">
                  {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold text-[#101828]">
                Timetable Completeness
              </h3>
              <button
                type="button"
                onClick={() => setCurrentPage('section-management')}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Manage Sections
              </button>
            </div>
            <div className="space-y-2.5">
              {completeness.sectionCoverage.map((item) => (
                <div key={item.section.id} className="flex items-center justify-between text-xs py-1">
                  <span className="font-medium text-[#101828]">{item.section.name}</span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      item.isConfigured ? 'text-[#16A34A]' : 'text-[#D97706]'
                    }`}
                  >
                    {item.isConfigured
                      ? `${item.eventsCount} sessions (${item.daysCovered}d)`
                      : 'NOT CONFIGURED'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              {conflicts.length > 0 ? (
                <>
                  <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
                  <span>{conflicts.length} scheduling conflicts detected</span>
                </>
              ) : (
                <>
                  <DoorOpen className="w-4 h-4 text-[#16A34A]" />
                  <span>All active bookings conflict-free</span>
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage('conflict-detection')}
              className="font-semibold text-[#2563EB] hover:underline"
            >
              Inspect
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
