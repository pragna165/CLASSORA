import React, { useMemo, useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import { useClassora } from '../context/ClassoraContext';
import { COLLEGE_PERIODS, WORKING_DAYS } from '../data/seedData';
import {
  calculateCompletenessStats,
  calculateRoomUtilization,
  searchRoomsAvailability,
} from '../services/availabilityEngine';
import { exportToCsv } from '../services/storage';
import { DayOfWeek } from '../types';

export function AnalyticsReportsPage() {
  const { db } = useClassora();
  const [exportDay, setExportDay] = useState<DayOfWeek>('MONDAY');
  const [exportPeriodId, setExportPeriodId] = useState<string>('P3');

  const utilization = useMemo(
    () =>
      calculateRoomUtilization(db.rooms, db.timetableEvents).sort(
        (a, b) => b.utilizationPercent - a.utilizationPercent
      ),
    [db.rooms, db.timetableEvents]
  );

  const completeness = useMemo(
    () => calculateCompletenessStats(db.rooms, db.sections, db.timetableEvents),
    [db.rooms, db.sections, db.timetableEvents]
  );

  const handleExportUtilizationCsv = () => {
    exportToCsv(
      'classora_room_utilization.csv',
      [
        'Room Code',
        'Room Name',
        'Building',
        'Floor',
        'Active',
        'Weekly Sessions',
        'Weekly Minutes',
        'Utilization %',
      ],
      utilization.map((u) => [
        u.room.code,
        u.room.name,
        u.room.buildingCode,
        u.room.floorLabel,
        u.room.isActive ? 'Yes' : 'No',
        u.weeklyEventsCount,
        u.weeklyMinutes,
        `${u.utilizationPercent}%`,
      ])
    );
  };

  const handleExportAvailabilityCsv = () => {
    const period = COLLEGE_PERIODS.find((p) => p.id === exportPeriodId) ?? COLLEGE_PERIODS[3];
    const results = searchRoomsAvailability(db.rooms, db.timetableEvents, {
      day: exportDay,
      startTime: period.startTime,
      endTime: period.endTime,
    });
    exportToCsv(
      `classora_availability_${exportDay.toLowerCase()}_${period.id}.csv`,
      [
        'Day',
        'Time Window',
        'Room Code',
        'Room Name',
        'Building',
        'Floor',
        'Type',
        'Status',
        'Occupying Event',
      ],
      results.map((r) => [
        exportDay,
        `${period.startTime}-${period.endTime}`,
        r.room.code,
        r.room.name,
        r.room.buildingCode,
        r.room.floorLabel,
        r.room.roomType,
        r.status,
        r.overlappingEvents.map((e) => `${e.sectionName}: ${e.subjectName}`).join('; ') || '—',
      ])
    );
  };

  const averageUtil = useMemo(() => {
    const active = utilization.filter((u) => u.room.isActive);
    if (active.length === 0) return 0;
    return Math.round(
      active.reduce((sum, u) => sum + u.utilizationPercent, 0) / active.length
    );
  }, [utilization]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
            Room Utilization Analytics & CSV Reports
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Computed directly from stored timetable records (Monday–Friday, 4 academic periods/day).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportUtilizationCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#101828] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Utilization CSV</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 font-medium">Average Room Utilization</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#101828]">
            {averageUtil}%
          </div>
          <div className="mt-1 text-xs text-slate-500">Across {db.rooms.filter((r) => r.isActive).length} active rooms</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 font-medium">Configured Rooms</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#16A34A]">
            {completeness.configuredRoomsCount} / {db.rooms.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Rooms with verified schedule state</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 font-medium">Unconfigured Rooms</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#D97706]">
            {completeness.unconfiguredRoomsCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Flagged Amber until configured</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 font-medium">Total Scheduled Events</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#2563EB]">
            {db.timetableEvents.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Lectures, labs, and seminars</div>
        </div>
      </div>

      {/* Availability Report Exporter */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-sm font-bold text-[#101828]">
            Export Slot-Specific Availability Report (CSV)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Download a snapshot of every room&apos;s computed availability status for any weekday period.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={exportDay}
            onChange={(e) => setExportDay(e.target.value as DayOfWeek)}
            className="px-3 py-2 text-xs bg-[#F7F8FC] border border-slate-200 rounded-lg"
          >
            {WORKING_DAYS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
          <select
            value={exportPeriodId}
            onChange={(e) => setExportPeriodId(e.target.value)}
            className="px-3 py-2 text-xs font-mono bg-[#F7F8FC] border border-slate-200 rounded-lg"
          >
            {COLLEGE_PERIODS.filter((p) => !p.isBreak).map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleExportAvailabilityCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Availability CSV</span>
          </button>
        </div>
      </div>

      {/* Detailed Room Utilization Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-[#101828] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#2563EB]" />
            <span>Weekly Room Utilization Breakdown (All 31 Spaces)</span>
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 font-semibold text-slate-500">
                <th className="py-3 px-4">Room</th>
                <th className="py-3 px-4">Block & Floor</th>
                <th className="py-3 px-4">Sessions / Wk</th>
                <th className="py-3 px-4">Scheduled Hours</th>
                <th className="py-3 px-4 w-56">Utilization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {utilization.map((row) => (
                <tr key={row.room.id} className="hover:bg-slate-50/60">
                  <td className="py-2.5 px-4 font-semibold text-[#101828]">
                    <span className="font-mono">{row.room.code}</span>
                    <span className="text-slate-500 font-normal ml-2">{row.room.name}</span>
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">
                    {row.room.buildingCode} · {row.room.floorLabel}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-[#101828]">
                    {row.weeklyEventsCount}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                    {(row.weeklyMinutes / 60).toFixed(1)} hrs
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#2563EB] rounded-full"
                          style={{ width: `${row.utilizationPercent}%` }}
                        />
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-[#101828] w-9 text-right">
                        {row.utilizationPercent}%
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
