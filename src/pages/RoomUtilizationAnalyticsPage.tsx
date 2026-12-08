import React, { useMemo } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  CalendarCheck,
  Layers,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useClassora } from '../context/ClassoraContext';
import { COLLEGE_PERIODS, WORKING_DAYS } from '../data/seedData';
import { calculateRoomUtilization, timeToMinutes } from '../services/availabilityEngine';
import { DayOfWeek, TimetableEvent } from '../types';

const DAILY_INSTRUCTIONAL_MINUTES = COLLEGE_PERIODS.filter((p) => !p.isBreak).reduce(
  (sum, p) => sum + (timeToMinutes(p.endTime) - timeToMinutes(p.startTime)),
  0
); // 220 mins/day

export function RoomUtilizationAnalyticsPage() {
  const { db, openRoomModal } = useClassora();

  const approvedBookings = useMemo(
    () => (db.bookings ?? []).filter((b) => b.status === 'APPROVED'),
    [db.bookings]
  );

  // Combine recurring timetable sessions with approved temporary bookings
  const combinedScheduleEvents = useMemo<TimetableEvent[]>(() => {
    const bookingEvents: TimetableEvent[] = approvedBookings.map((b) => ({
      id: `booking-${b.id}`,
      sectionId: 'temporary-booking',
      sectionName: 'Temporary Booking',
      subjectName: b.purpose,
      subjectCode: 'BOOKING',
      facultyId: b.requestedByUserId,
      facultyName: b.requestedByName,
      day: b.day,
      startTime: b.startTime,
      endTime: b.endTime,
      roomId: b.roomId,
      eventType: 'SEMINAR',
      source: 'MANUAL',
      createdAt: b.createdAt,
    }));
    return [...db.timetableEvents, ...bookingEvents];
  }, [approvedBookings, db.timetableEvents]);

  const roomUtilization = useMemo(
    () => calculateRoomUtilization(db.rooms, combinedScheduleEvents),
    [combinedScheduleEvents, db.rooms]
  );

  const activeRooms = useMemo(() => db.rooms.filter((r) => r.isActive), [db.rooms]);
  const activeClassrooms = useMemo(
    () => activeRooms.filter((r) => r.roomType === 'CLASSROOM'),
    [activeRooms]
  );
  const activeConfiguredRooms = useMemo(
    () =>
      activeRooms.filter(
        (r) => r.timetableConfigured || combinedScheduleEvents.some((e) => e.roomId === r.id)
      ),
    [activeRooms, combinedScheduleEvents]
  );

  const mostUsedRooms = useMemo(
    () =>
      roomUtilization
        .filter((u) => u.room.isActive && u.weeklyEventsCount > 0)
        .sort((a, b) => {
          if (b.weeklyMinutes !== a.weeklyMinutes) return b.weeklyMinutes - a.weeklyMinutes;
          return a.room.code.localeCompare(b.room.code);
        })
        .slice(0, 6),
    [roomUtilization]
  );

  const leastUsedRooms = useMemo(
    () =>
      roomUtilization
        .filter((u) => u.room.isActive && u.room.timetableConfigured)
        .sort((a, b) => {
          if (a.weeklyMinutes !== b.weeklyMinutes) return a.weeklyMinutes - b.weeklyMinutes;
          return a.room.code.localeCompare(b.room.code);
        })
        .slice(0, 6),
    [roomUtilization]
  );

  const buildingUsage = useMemo(() => {
    return db.buildings.map((building) => {
      const buildingRows = roomUtilization.filter(
        (u) => u.room.buildingId === building.id && u.room.isActive
      );
      const configuredCount = buildingRows.filter(
        (u) => u.room.timetableConfigured || u.weeklyEventsCount > 0
      ).length;
      const totalSessions = buildingRows.reduce((s, u) => s + u.weeklyEventsCount, 0);
      const totalMinutes = buildingRows.reduce((s, u) => s + u.weeklyMinutes, 0);
      const maxMinutes = configuredCount * DAILY_INSTRUCTIONAL_MINUTES * WORKING_DAYS.length;
      const occupancyPercent =
        maxMinutes > 0 ? Math.min(100, Math.round((totalMinutes / maxMinutes) * 100)) : 0;

      return {
        building,
        activeRoomsCount: buildingRows.length,
        configuredCount,
        totalSessions,
        totalMinutes,
        occupancyPercent,
      };
    });
  }, [db.buildings, roomUtilization]);

  const floorUsage = useMemo(() => {
    const rows: {
      key: string;
      buildingCode: string;
      floorNumber: number;
      floorLabel: string;
      totalRooms: number;
      activeRooms: number;
      configuredRooms: number;
      sessionsCount: number;
      totalMinutes: number;
      occupancyPercent: number;
    }[] = [];

    for (const building of db.buildings) {
      for (let floorNum = 0; floorNum < building.floorsCount; floorNum++) {
        const floorLabel =
          building.floorLabels[floorNum] ??
          (floorNum === 0 ? 'Ground Floor' : `Floor ${floorNum}`);
        const matching = roomUtilization.filter(
          (u) => u.room.buildingId === building.id && u.room.floorNumber === floorNum
        );
        const activeOnFloor = matching.filter((u) => u.room.isActive);
        const configuredOnFloor = activeOnFloor.filter(
          (u) => u.room.timetableConfigured || u.weeklyEventsCount > 0
        );
        const sessionsCount = activeOnFloor.reduce((s, u) => s + u.weeklyEventsCount, 0);
        const totalMinutes = activeOnFloor.reduce((s, u) => s + u.weeklyMinutes, 0);
        const maxMinutes =
          configuredOnFloor.length * DAILY_INSTRUCTIONAL_MINUTES * WORKING_DAYS.length;
        const occupancyPercent =
          maxMinutes > 0 ? Math.min(100, Math.round((totalMinutes / maxMinutes) * 100)) : 0;

        rows.push({
          key: `${building.code}-${floorNum}`,
          buildingCode: building.code,
          floorNumber: floorNum,
          floorLabel,
          totalRooms: matching.length,
          activeRooms: activeOnFloor.length,
          configuredRooms: configuredOnFloor.length,
          sessionsCount,
          totalMinutes,
          occupancyPercent,
        });
      }
    }

    return rows;
  }, [db.buildings, roomUtilization]);

  const dailyOccupancy = useMemo(() => {
    const activeConfiguredIds = new Set(activeConfiguredRooms.map((r) => r.id));
    const maxDailyMinutes = activeConfiguredIds.size * DAILY_INSTRUCTIONAL_MINUTES;

    return WORKING_DAYS.map((dayObj) => {
      const dayEvents = combinedScheduleEvents.filter(
        (e) => e.day === dayObj.id && activeConfiguredIds.has(e.roomId)
      );
      const dayMinutes = dayEvents.reduce(
        (sum, e) => sum + Math.max(0, timeToMinutes(e.endTime) - timeToMinutes(e.startTime)),
        0
      );
      const distinctRoomsUsed = new Set(dayEvents.map((e) => e.roomId)).size;
      const occupancyPercent =
        maxDailyMinutes > 0 ? Math.min(100, Math.round((dayMinutes / maxDailyMinutes) * 100)) : 0;

      return {
        day: dayObj.id as DayOfWeek,
        label: dayObj.label,
        short: dayObj.short,
        sessionsCount: dayEvents.length,
        distinctRoomsUsed,
        totalConfiguredRooms: activeConfiguredIds.size,
        dayMinutes,
        occupancyPercent,
      };
    });
  }, [activeConfiguredRooms, combinedScheduleEvents]);

  const avgDailyOccupancy = useMemo(() => {
    if (dailyOccupancy.length === 0) return 0;
    return Math.round(
      dailyOccupancy.reduce((sum, d) => sum + d.occupancyPercent, 0) / dailyOccupancy.length
    );
  }, [dailyOccupancy]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#101828] tracking-tight">
            Room Utilization Analytics
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Computed directly from {db.timetableEvents.length} scheduled timetable session(s) and{' '}
            {approvedBookings.length} approved temporary booking(s) across Monday–Friday instructional hours.
          </p>
        </div>
      </div>

      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Active Classrooms</span>
            <Building2 className="w-4 h-4 text-[#2563EB]" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#101828]">
            {activeClassrooms.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {activeRooms.length} total active rooms (labs, halls &amp; classrooms)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Schedule-Configured Active</span>
            <Layers className="w-4 h-4 text-[#16A34A]" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#16A34A]">
            {activeConfiguredRooms.length} / {activeRooms.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Capacity baseline: {DAILY_INSTRUCTIONAL_MINUTES} mins/day per room
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Average Daily Occupancy</span>
            <Activity className="w-4 h-4 text-[#2563EB]" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#2563EB]">
            {avgDailyOccupancy}%
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Across configured active rooms (Mon–Fri)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Approved Temp Bookings</span>
            <CalendarCheck className="w-4 h-4 text-[#101828]" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#101828]">
            {approvedBookings.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Included alongside {db.timetableEvents.length} timetable events
          </div>
        </div>
      </div>

      {/* Daily Occupancy Percentage (Mon-Fri) & Building-wise Usage */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#101828] flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#2563EB]" />
              <span>Daily Occupancy Percentage (Mon–Fri)</span>
            </h3>
            <span className="text-xs text-slate-500 font-mono">
              {activeConfiguredRooms.length} active configured rooms
            </span>
          </div>

          <div className="space-y-3.5">
            {dailyOccupancy.map((day) => (
              <div key={day.day} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#101828]">{day.label}</span>
                  <span className="font-mono tabular-nums text-slate-600">
                    {day.sessionsCount} sessions · {day.distinctRoomsUsed}/{day.totalConfiguredRooms} rooms ·{' '}
                    <strong className="text-[#101828]">{day.occupancyPercent}%</strong>
                  </span>
                </div>
                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB] rounded-full transition-all"
                    style={{ width: `${day.occupancyPercent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#101828] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#2563EB]" />
              <span>Building-Wise Room Usage</span>
            </h3>
            <span className="text-xs text-slate-500">Active rooms</span>
          </div>

          <div className="space-y-4">
            {buildingUsage.map((b) => (
              <div
                key={b.building.id}
                className="p-4 rounded-xl bg-[#F7F8FC] border border-slate-200 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-display text-sm font-bold text-[#101828]">
                      {b.building.fullName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {b.activeRoomsCount} active rooms ({b.configuredCount} configured) ·{' '}
                      {b.totalSessions} weekly sessions · {(b.totalMinutes / 60).toFixed(1)} hrs
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-lg font-bold text-[#2563EB]">
                    {b.occupancyPercent}%
                  </div>
                </div>
                <div className="h-2 bg-white border border-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#101828] rounded-full"
                    style={{ width: `${b.occupancyPercent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Most-Used & Least-Used Rooms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#101828] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#16A34A]" />
              <span>Most-Used Rooms</span>
            </h3>
            <span className="text-xs text-slate-500">Active rooms by scheduled hours</span>
          </div>
          {mostUsedRooms.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 text-center">
              No scheduled sessions or approved bookings recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {mostUsedRooms.map((row) => (
                <button
                  key={row.room.id}
                  type="button"
                  onClick={() => openRoomModal(row.room.id)}
                  className="w-full text-left px-5 py-3 hover:bg-slate-50 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#101828]">
                      <span className="font-mono">{row.room.code}</span>
                      <span className="text-slate-500 font-normal ml-2">{row.room.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {row.room.buildingCode} · {row.room.floorLabel} · {row.weeklyEventsCount} session(s)
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums text-xs font-bold text-[#16A34A]">
                      {row.utilizationPercent}%
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-slate-500">
                      {(row.weeklyMinutes / 60).toFixed(1)} hrs
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#101828] flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-[#D97706]" />
              <span>Least-Used Rooms</span>
            </h3>
            <span className="text-xs text-slate-500">Configured active rooms</span>
          </div>
          {leastUsedRooms.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 text-center">
              No configured active rooms found.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {leastUsedRooms.map((row) => (
                <button
                  key={row.room.id}
                  type="button"
                  onClick={() => openRoomModal(row.room.id)}
                  className="w-full text-left px-5 py-3 hover:bg-slate-50 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#101828]">
                      <span className="font-mono">{row.room.code}</span>
                      <span className="text-slate-500 font-normal ml-2">{row.room.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {row.room.buildingCode} · {row.room.floorLabel} · {row.weeklyEventsCount} session(s)
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums text-xs font-bold text-[#101828]">
                      {row.utilizationPercent}%
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-slate-500">
                      {(row.weeklyMinutes / 60).toFixed(1)} hrs
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Floor-Wise Room Usage Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-[#101828] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#2563EB]" />
            <span>Floor-Wise Room Usage</span>
          </h3>
          <span className="text-xs text-slate-500">All floors across SVB &amp; SMVB</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 font-semibold text-slate-500">
                <th className="py-3 px-4">Building &amp; Floor</th>
                <th className="py-3 px-4">Active / Total Rooms</th>
                <th className="py-3 px-4">Configured Rooms</th>
                <th className="py-3 px-4">Weekly Sessions</th>
                <th className="py-3 px-4">Scheduled Hours</th>
                <th className="py-3 px-4 w-52">Floor Occupancy %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {floorUsage.map((row) => (
                <tr key={row.key} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-semibold text-[#101828]">
                    {row.buildingCode} · {row.floorLabel}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                    {row.activeRooms} / {row.totalRooms}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                    {row.configuredRooms}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#101828]">
                    {row.sessionsCount}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                    {(row.totalMinutes / 60).toFixed(1)} hrs
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#2563EB] rounded-full"
                          style={{ width: `${row.occupancyPercent}%` }}
                        />
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-[#101828] w-9 text-right">
                        {row.occupancyPercent}%
                      </span>
                    </div>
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
