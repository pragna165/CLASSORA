import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  Layers,
  Loader2,
  MapPin,
} from 'lucide-react';
import { StatusIndicator } from '../components/StatusIndicator';
import { useClassora } from '../context/ClassoraContext';
import { COLLEGE_PERIODS, ROOM_TYPE_LABELS } from '../data/seedData';
import { ApiClientError, apiClient } from '../services/apiClient';
import {
  dateToDayOfWeek,
  formatTime12h,
  getDefaultWeekdayDate,
  isValidTimeRange,
} from '../services/availabilityEngine';
import { RoomAvailabilityResult } from '../types';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function isValidCalendarDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function LiveFloorMapPage() {
  const { db, openRoomModal } = useClassora();

  const [selectedBuildingCode, setSelectedBuildingCode] = useState<string>(
    db.buildings[0]?.code ?? 'SVB'
  );
  const [selectedFloor, setSelectedFloor] = useState<string>('ALL');
  const [date, setDate] = useState<string>(() => getDefaultWeekdayDate());
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('P3');
  const [startTime, setStartTime] = useState<string>('10:40');
  const [endTime, setEndTime] = useState<string>('11:35');

  const [isLoadingMap, setIsLoadingMap] = useState<boolean>(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [roomStatuses, setRoomStatuses] = useState<RoomAvailabilityResult[]>([]);

  const activeBuilding = useMemo(
    () =>
      db.buildings.find((b) => b.code === selectedBuildingCode) ?? db.buildings[0],
    [db.buildings, selectedBuildingCode]
  );

  const floorOptions = useMemo(() => {
    if (!activeBuilding) return [];
    return activeBuilding.floorLabels.map((label, idx) => ({
      floorNumber: idx,
      floorLabel: label,
    }));
  }, [activeBuilding]);

  const loadFloorStatuses = useCallback(
    async (
      targetBuildingCode: string,
      targetDate: string,
      targetStart: string,
      targetEnd: string
    ) => {
      if (!targetDate || !isValidCalendarDate(targetDate)) {
        setMapError('Please select a valid weekday date (YYYY-MM-DD).');
        setRoomStatuses([]);
        return;
      }
      if (dateToDayOfWeek(targetDate) === 'WEEKEND') {
        setMapError('Selected date falls on a weekend. Campus rooms follow Monday–Friday timetables.');
        setRoomStatuses([]);
        return;
      }
      if (!TIME_PATTERN.test(targetStart) || !TIME_PATTERN.test(targetEnd) || !isValidTimeRange(targetStart, targetEnd)) {
        setMapError('End time must be strictly later than start time.');
        setRoomStatuses([]);
        return;
      }

      setIsLoadingMap(true);
      setMapError(null);
      try {
        const res = await apiClient.availability.search({
          date: targetDate,
          startTime: targetStart,
          endTime: targetEnd,
          buildingCode: targetBuildingCode,
        });
        setRoomStatuses(res.results);
      } catch (err) {
        const msg =
          err instanceof ApiClientError
            ? err.message
            : err instanceof Error && err.message
              ? err.message
              : 'Unable to load floor status.';
        setMapError(msg);
        setRoomStatuses([]);
      } finally {
        setIsLoadingMap(false);
      }
    },
    []
  );

  useEffect(() => {
    if (activeBuilding) {
      void loadFloorStatuses(activeBuilding.code, date, startTime, endTime);
    }
  }, [activeBuilding, date, endTime, loadFloorStatuses, startTime]);

  const handleBuildingSelect = (code: string) => {
    setSelectedBuildingCode(code);
    setSelectedFloor('ALL');
  };

  const handlePeriodPresetChange = (periodId: string) => {
    setSelectedPeriodId(periodId);
    if (periodId !== 'CUSTOM') {
      const found = COLLEGE_PERIODS.find((p) => p.id === periodId);
      if (found) {
        setStartTime(found.startTime);
        setEndTime(found.endTime);
      }
    }
  };

  const visibleFloors = useMemo(() => {
    if (!activeBuilding) return [];
    if (selectedFloor === 'ALL') {
      return floorOptions;
    }
    const targetNum = Number(selectedFloor);
    return floorOptions.filter((f) => f.floorNumber === targetNum);
  }, [activeBuilding, floorOptions, selectedFloor]);

  const visibleRooms = useMemo(() => {
    if (selectedFloor === 'ALL') return roomStatuses;
    const targetNum = Number(selectedFloor);
    return roomStatuses.filter((r) => r.room.floorNumber === targetNum);
  }, [roomStatuses, selectedFloor]);

  const counts = useMemo(
    () => ({
      available: visibleRooms.filter((r) => r.status === 'AVAILABLE').length,
      occupied: visibleRooms.filter((r) => r.status === 'OCCUPIED').length,
      inactive: visibleRooms.filter((r) => r.status === 'INACTIVE').length,
      notConfigured: visibleRooms.filter((r) => r.status === 'NOT_CONFIGURED').length,
    }),
    [visibleRooms]
  );

  if (!activeBuilding) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
        Campus building directory is loading.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Building Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#101828] tracking-tight">
            Live Floor Map
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Floor-wise wing layout across {db.buildings.map((b) => b.code).join(' and ')} blocks. Click any room bay to view permitted room details.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg self-start">
          {db.buildings.map((bld) => {
            const count = db.rooms.filter((r) => r.buildingId === bld.id).length;
            return (
              <button
                key={bld.id}
                type="button"
                onClick={() => handleBuildingSelect(bld.code)}
                className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeBuilding.code === bld.code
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

      {/* Controls Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#2563EB]" />
            <span className="font-display text-sm font-bold text-[#101828]">
              {activeBuilding.fullName}
            </span>
            <span className="text-xs text-slate-500 font-mono">
              · {activeBuilding.floorsCount} Floors
            </span>
          </div>
          <span className="text-xs text-slate-500 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            <span>Floor-wise directory layout (CAD floorplans not attached)</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div>
            <label
              htmlFor="floor-map-floor"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Floor
            </label>
            <select
              id="floor-map-floor"
              value={selectedFloor}
              onChange={(e) => setSelectedFloor(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium bg-[#F7F8FC] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            >
              <option value="ALL">All Floors ({activeBuilding.floorsCount})</option>
              {floorOptions.map((f) => (
                <option key={f.floorNumber} value={String(f.floorNumber)}>
                  {f.floorLabel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="floor-map-date"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Date (Mon–Fri)
            </label>
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="floor-map-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full pl-8 pr-3 py-2 text-xs font-mono tabular-nums bg-[#F7F8FC] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="floor-map-period"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Time Slot Preset
            </label>
            <select
              id="floor-map-period"
              value={selectedPeriodId}
              onChange={(e) => handlePeriodPresetChange(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium bg-[#F7F8FC] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            >
              {COLLEGE_PERIODS.filter((p) => !p.isBreak).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.shortLabel}
                </option>
              ))}
              <option value="CUSTOM">Custom Time Window</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="floor-map-start"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Start Time
            </label>
            <input
              id="floor-map-start"
              type="time"
              value={startTime}
              onChange={(e) => {
                setSelectedPeriodId('CUSTOM');
                setStartTime(e.target.value);
              }}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-[#F7F8FC] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label
              htmlFor="floor-map-end"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              End Time
            </label>
            <input
              id="floor-map-end"
              type="time"
              value={endTime}
              onChange={(e) => {
                setSelectedPeriodId('CUSTOM');
                setEndTime(e.target.value);
              }}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-[#F7F8FC] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            />
          </div>
        </div>
      </div>

      {/* Legend & Live Floor Summary Counts */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-1">
        <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600">
          <span className="inline-flex items-center gap-2">
            <StatusIndicator status="AVAILABLE" />
            <span className="font-mono font-semibold text-[#101828]">({counts.available})</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <StatusIndicator status="OCCUPIED" />
            <span className="font-mono font-semibold text-[#101828]">({counts.occupied})</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <StatusIndicator status="INACTIVE" />
            <span className="font-mono font-semibold text-[#101828]">({counts.inactive})</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <StatusIndicator status="NOT_CONFIGURED" />
            <span className="font-mono font-semibold text-[#101828]">({counts.notConfigured})</span>
          </span>
        </div>

        {!mapError && (
          <div className="text-xs font-mono tabular-nums text-slate-500">
            {date} · {formatTime12h(startTime)} – {formatTime12h(endTime)}
          </div>
        )}
      </div>

      {mapError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-[#DC2626] flex items-center gap-3"
        >
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{mapError}</span>
        </div>
      )}

      {isLoadingMap && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <Loader2 className="w-6 h-6 text-[#2563EB] animate-spin mx-auto" />
          <div className="text-xs font-semibold text-slate-600">
            Refreshing live floor occupancy...
          </div>
        </div>
      )}

      {/* Architectural Floor-Wise Map Layout */}
      {!isLoadingMap && !mapError && (
        <div className="space-y-5">
          {visibleFloors.map((floor) => {
            const floorRooms = visibleRooms
              .filter((r) => r.room.floorNumber === floor.floorNumber)
              .sort((a, b) => a.room.code.localeCompare(b.room.code));

            const mid = Math.ceil(floorRooms.length / 2);
            const northWing = floorRooms.slice(0, mid);
            const southWing = floorRooms.slice(mid);

            const renderRoomBay = (res: RoomAvailabilityResult) => {
              const bayStyle =
                res.status === 'AVAILABLE'
                  ? 'border-emerald-300 bg-emerald-50/40 hover:border-emerald-500'
                  : res.status === 'OCCUPIED'
                    ? 'border-red-300 bg-red-50/40 hover:border-red-500'
                    : res.status === 'INACTIVE'
                      ? 'border-slate-300 bg-slate-100/90 hover:border-slate-400'
                      : 'border-amber-200 bg-amber-50/40 hover:border-amber-400';

              const dotColor =
                res.status === 'AVAILABLE'
                  ? 'bg-[#16A34A]'
                  : res.status === 'OCCUPIED'
                    ? 'bg-[#DC2626]'
                    : res.status === 'INACTIVE'
                      ? 'bg-[#64748B]'
                      : 'bg-[#D97706]';

              return (
                <button
                  key={res.room.id}
                  type="button"
                  onClick={() => openRoomModal(res.room.id)}
                  className={`text-left border-2 rounded-xl p-4 transition-colors flex flex-col justify-between gap-2.5 min-h-[116px] ${bayStyle}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-[#101828]">
                        {res.room.code}
                      </span>
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotColor}`}
                        aria-hidden="true"
                      />
                    </div>
                    <div className="text-xs font-semibold text-slate-800 mt-1">
                      {res.room.name}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {ROOM_TYPE_LABELS[res.room.roomType] ?? res.room.roomType}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 text-[11px] font-medium">
                    {res.status === 'AVAILABLE' && (
                      <span className="text-[#16A34A]">Available</span>
                    )}
                    {res.status === 'OCCUPIED' && (
                      <span className="text-[#DC2626] block truncate">
                        Occupied
                        {res.overlappingEvents[0]
                          ? ` · ${res.overlappingEvents[0].sectionName === 'Temporary Booking' ? res.overlappingEvents[0].subjectName : res.overlappingEvents[0].sectionName}`
                          : ''}
                      </span>
                    )}
                    {res.status === 'INACTIVE' && (
                      <span className="text-[#64748B]">Inactive</span>
                    )}
                    {res.status === 'NOT_CONFIGURED' && (
                      <span className="text-[#D97706]">Not Configured</span>
                    )}
                  </div>
                </button>
              );
            };

            return (
              <section
                key={floor.floorNumber}
                className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#2563EB]" />
                    <h3 className="font-display text-base font-bold text-[#101828]">
                      {activeBuilding.code} · {floor.floorLabel}
                    </h3>
                  </div>
                  <span className="font-mono tabular-nums text-xs text-slate-500">
                    {floorRooms.length} room{floorRooms.length === 1 ? '' : 's'}
                  </span>
                </div>

                {floorRooms.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    No rooms recorded on this floor.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {/* Wing A */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                      {northWing.map(renderRoomBay)}
                    </div>

                    {/* Central Corridor Strip */}
                    {southWing.length > 0 && (
                      <div className="bg-[#F7F8FC] border border-dashed border-slate-300 rounded-lg py-1.5 px-4 flex items-center justify-between text-[11px] font-mono text-slate-500">
                        <span>{activeBuilding.code} CORRIDOR · {floor.floorLabel.toUpperCase()}</span>
                        <span>WING A / WING B</span>
                      </div>
                    )}

                    {/* Wing B */}
                    {southWing.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                        {southWing.map(renderRoomBay)}
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
