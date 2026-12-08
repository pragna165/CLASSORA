import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  Layers,
  Loader2,
  SearchX,
  Sparkles,
} from 'lucide-react';
import { StatusIndicator } from '../components/StatusIndicator';
import { useClassora } from '../context/ClassoraContext';
import { ROOM_TYPE_LABELS } from '../data/seedData';
import { ApiClientError, apiClient } from '../services/apiClient';
import {
  dateToDayOfWeek,
  formatTime12h,
  getDefaultWeekdayDate,
  isValidTimeRange,
} from '../services/availabilityEngine';
import { DayOfWeek, RoomAvailabilityResult } from '../types';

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

function buildShortReason(item: RoomAvailabilityResult, matchedFacilities: string[]): string {
  const typePrefix = item.room.roomType === 'LAB' ? 'Lab space · ' : '';
  const facilitySuffix =
    matchedFacilities.length > 0 ? ` · Has ${matchedFacilities.join(', ')}` : '';
  if (item.dayEvents.length === 0) {
    return `${typePrefix}Confirmed free · No classes scheduled this day${facilitySuffix}`;
  }
  return `${typePrefix}Confirmed free for full slot · ${item.dayEvents.length} other session${
    item.dayEvents.length > 1 ? 's' : ''
  } today${facilitySuffix}`;
}

function sortRecommendations(
  items: RoomAvailabilityResult[],
  preferScore: boolean
): RoomAvailabilityResult[] {
  return [...items].sort((a, b) => {
    if (preferScore && b.recommendationScore !== a.recommendationScore) {
      return b.recommendationScore - a.recommendationScore;
    }
    const buildingCmp = a.room.buildingCode.localeCompare(b.room.buildingCode);
    if (buildingCmp !== 0) return buildingCmp;
    if (a.room.floorNumber !== b.room.floorNumber) {
      return a.room.floorNumber - b.room.floorNumber;
    }
    return a.room.code.localeCompare(b.room.code);
  });
}

interface ActiveQuerySummary {
  day: DayOfWeek;
  date: string;
  startTime: string;
  endTime: string;
  buildingCode: string;
  floorFilter: string;
  facilityFilter: string;
  excludedCount: number;
}

export function SmartRoomFinderPage() {
  const { db, openRoomModal } = useClassora();

  const [date, setDate] = useState<string>(() => getDefaultWeekdayDate());
  const [startTime, setStartTime] = useState<string>('10:40');
  const [endTime, setEndTime] = useState<string>('11:35');
  const [buildingCode, setBuildingCode] = useState<string>('ALL');
  const [floorFilter, setFloorFilter] = useState<string>('ALL');
  const [facilityFilter, setFacilityFilter] = useState<string>('ALL');

  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<RoomAvailabilityResult[]>([]);
  const [activeQuery, setActiveQuery] = useState<ActiveQuerySummary | null>(null);

  const floorOptions = useMemo(() => {
    const map = new Map<number, string>();
    const scopedRooms =
      buildingCode === 'ALL'
        ? db.rooms
        : db.rooms.filter((r) => r.buildingCode === buildingCode);
    for (const r of scopedRooms) {
      if (!map.has(r.floorNumber)) {
        map.set(r.floorNumber, r.floorLabel);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [buildingCode, db.rooms]);

  const availableFacilities = useMemo(() => {
    const set = new Set<string>();
    for (const r of db.rooms) {
      for (const eq of r.equipment ?? []) {
        const clean = eq.trim();
        if (clean) set.add(clean);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [db.rooms]);

  const validateInputs = useCallback(
    (targetDate: string, targetStart: string, targetEnd: string): string | null => {
      if (!targetDate || !isValidCalendarDate(targetDate)) {
        return 'Please select a valid calendar date.';
      }
      if (dateToDayOfWeek(targetDate) === 'WEEKEND') {
        return 'The selected date falls on a weekend. CLASSORA classes operate Monday through Friday.';
      }
      if (!TIME_PATTERN.test(targetStart) || !TIME_PATTERN.test(targetEnd)) {
        return 'Please enter valid start and end times in 24-hour HH:MM format.';
      }
      if (!isValidTimeRange(targetStart, targetEnd)) {
        return 'Invalid time range: end time must be strictly after start time.';
      }
      return null;
    },
    []
  );

  const runSearch = useCallback(
    async (
      targetDate: string,
      targetStart: string,
      targetEnd: string,
      targetBuilding: string,
      targetFloor: string,
      targetFacility: string
    ) => {
      const errorMsg = validateInputs(targetDate, targetStart, targetEnd);
      if (errorMsg) {
        setValidationError(errorMsg);
        setSearchError(null);
        setRecommendations([]);
        setActiveQuery(null);
        return;
      }

      setValidationError(null);
      setSearchError(null);
      setIsSearching(true);

      try {
        const parsedFloor = targetFloor === 'ALL' ? 'ALL' : Number(targetFloor);
        const requiredEquipment =
          targetFacility !== 'ALL' && availableFacilities.length > 0
            ? targetFacility
            : undefined;

        const response = await apiClient.availability.search({
          date: targetDate,
          startTime: targetStart,
          endTime: targetEnd,
          buildingCode: targetBuilding,
          floorNumber: parsedFloor,
          requiredEquipment,
        });

        // Keep only active rooms with configured schedules that are AVAILABLE for the full slot
        const eligible = response.results.filter((item) => {
          if (
            item.status !== 'AVAILABLE' ||
            !item.room.isActive ||
            !item.room.timetableConfigured
          ) {
            return false;
          }
          if (requiredEquipment) {
            const roomEq = (item.room.equipment ?? []).map((e) => e.trim().toLowerCase());
            return roomEq.includes(requiredEquipment.toLowerCase());
          }
          return true;
        });

        const sorted = sortRecommendations(eligible, Boolean(requiredEquipment));

        setRecommendations(sorted);
        setActiveQuery({
          day: response.day,
          date: targetDate,
          startTime: response.startTime,
          endTime: response.endTime,
          buildingCode: targetBuilding,
          floorFilter: targetFloor,
          facilityFilter: targetFacility,
          excludedCount: response.results.length - eligible.length,
        });
      } catch (err) {
        const message =
          err instanceof ApiClientError
            ? err.message
            : err instanceof Error && err.message
              ? err.message
              : 'Unable to verify room availability from the server.';
        setSearchError(message);
        setRecommendations([]);
        setActiveQuery(null);
      } finally {
        setIsSearching(false);
      }
    },
    [availableFacilities.length, validateInputs]
  );

  useEffect(() => {
    void runSearch(date, startTime, endTime, buildingCode, floorFilter, facilityFilter);
    // Run initial verified recommendation lookup once on mount with default weekday/slot
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleBuildingChange = (nextBuilding: string) => {
    setBuildingCode(nextBuilding);
    setFloorFilter('ALL');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(date, startTime, endTime, buildingCode, floorFilter, facilityFilter);
  };

  const activeFloorLabel = useMemo(() => {
    if (!activeQuery || activeQuery.floorFilter === 'ALL') return null;
    const found = floorOptions.find(([num]) => String(num) === activeQuery.floorFilter);
    return found ? found[1] : `Floor ${activeQuery.floorFilter}`;
  }, [activeQuery, floorOptions]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#101828] tracking-tight">
          Smart Room Finder
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Find verified available rooms for your entire requested window, sorted by building and floor using live campus timetables and approved bookings.
        </p>
      </div>

      {/* Filter & Search Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label
              htmlFor="smart-finder-date"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Date (Mon–Fri)
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="smart-finder-date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setValidationError(null);
                }}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="smart-finder-start"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Start Time
            </label>
            <input
              id="smart-finder-start"
              type="time"
              value={startTime}
              onChange={(e) => {
                setStartTime(e.target.value);
                setValidationError(null);
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] font-mono tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="smart-finder-end"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              End Time
            </label>
            <input
              id="smart-finder-end"
              type="time"
              value={endTime}
              onChange={(e) => {
                setEndTime(e.target.value);
                setValidationError(null);
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] font-mono tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="smart-finder-building"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Building (Optional)
            </label>
            <select
              id="smart-finder-building"
              value={buildingCode}
              onChange={(e) => handleBuildingChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            >
              <option value="ALL">All Buildings (SVB &amp; SMVB)</option>
              {db.buildings.map((b) => (
                <option key={b.id} value={b.code}>
                  {b.code} Block
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label
              htmlFor="smart-finder-floor"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Floor (Optional)
            </label>
            <select
              id="smart-finder-floor"
              value={floorFilter}
              onChange={(e) => setFloorFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            >
              <option value="ALL">All Floors</option>
              {floorOptions.map(([num, label]) => (
                <option key={num} value={String(num)}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-1 lg:col-span-2">
            <label
              htmlFor="smart-finder-facility"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Required Facility (Optional)
            </label>
            {availableFacilities.length > 0 ? (
              <select
                id="smart-finder-facility"
                value={facilityFilter}
                onChange={(e) => setFacilityFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
              >
                <option value="ALL">Any Facility</option>
                {availableFacilities.map((eq) => (
                  <option key={eq} value={eq}>
                    {eq}
                  </option>
                ))}
              </select>
            ) : (
              <div
                id="smart-finder-facility"
                className="px-3 py-2 text-xs text-slate-500 bg-[#F7F8FC] border border-slate-200 rounded-lg"
              >
                No facility tags are configured in the current room inventory.
              </div>
            )}
          </div>

          <div>
            <button
              type="submit"
              disabled={isSearching}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap"
            >
              {isSearching ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{isSearching ? 'Searching...' : 'Find Best Rooms'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Input Validation Error */}
      {validationError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-[#DC2626] flex items-center gap-3"
        >
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Backend / API Error */}
      {searchError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-[#DC2626] flex items-center gap-3"
        >
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{searchError}</span>
        </div>
      )}

      {/* Loading State */}
      {isSearching && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <Loader2 className="w-7 h-7 text-[#2563EB] animate-spin mx-auto" />
          <div className="font-display text-sm font-bold text-[#101828]">
            Evaluating Verified Timetables
          </div>
          <p className="text-xs text-slate-500">
            Checking active, schedule-configured rooms for full-period availability...
          </p>
        </div>
      )}

      {/* Results Header & Compact Cards */}
      {!isSearching && !validationError && !searchError && activeQuery && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              <h3 className="font-display text-base font-bold text-[#101828]">
                Recommended Rooms ({recommendations.length})
              </h3>
            </div>
            <div className="text-xs text-slate-500 font-mono tabular-nums">
              {activeQuery.day.charAt(0) + activeQuery.day.slice(1).toLowerCase()} ·{' '}
              {formatTime12h(activeQuery.startTime)} – {formatTime12h(activeQuery.endTime)}
              {activeQuery.buildingCode !== 'ALL' ? ` · ${activeQuery.buildingCode} Block` : ''}
              {activeFloorLabel ? ` · ${activeFloorLabel}` : ''}
              {activeQuery.facilityFilter !== 'ALL' ? ` · ${activeQuery.facilityFilter}` : ''}
            </div>
          </div>

          {recommendations.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <SearchX className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="font-display text-base font-bold text-[#101828]">
                No Available Rooms Found
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                No active, schedule-configured rooms are free for the entire{' '}
                {formatTime12h(activeQuery.startTime)} – {formatTime12h(activeQuery.endTime)} window
                {activeQuery.buildingCode !== 'ALL'
                  ? ` in ${activeQuery.buildingCode} Block`
                  : ''}
                {activeFloorLabel ? ` (${activeFloorLabel})` : ''}
                . Try adjusting your time range, floor, or selecting All Buildings.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {recommendations.map((res) => {
                const matchedFacilities =
                  activeQuery.facilityFilter !== 'ALL' ? [activeQuery.facilityFilter] : [];
                return (
                  <button
                    key={res.room.id}
                    type="button"
                    onClick={() => openRoomModal(res.room.id)}
                    className="text-left bg-white border border-emerald-200 hover:border-emerald-400 rounded-xl p-5 transition-colors flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-base font-bold text-[#101828]">
                            {res.room.code}
                          </div>
                          <div className="text-sm font-medium text-slate-700 mt-0.5">
                            {res.room.name}
                          </div>
                        </div>
                        <StatusIndicator status={res.status} compact />
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5" />
                          <span>{res.room.buildingCode}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Layers className="w-3.5 h-3.5" />
                          <span>{res.room.floorLabel}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{ROOM_TYPE_LABELS[res.room.roomType] ?? res.room.roomType}</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 text-xs text-[#16A34A] font-medium">
                      {buildShortReason(res, matchedFacilities)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
