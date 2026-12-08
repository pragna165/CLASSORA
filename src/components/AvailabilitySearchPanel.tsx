import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  Clock,
  Layers,
  Search,
  Sparkles,
} from 'lucide-react';
import { StatusIndicator } from './StatusIndicator';
import { useClassora } from '../context/ClassoraContext';
import { COLLEGE_PERIODS, ROOM_TYPE_LABELS } from '../data/seedData';
import {
  dateToDayOfWeek,
  formatTime12h,
  getDefaultWeekdayDate,
  isValidTimeRange,
  searchRoomsAvailability,
} from '../services/availabilityEngine';
import { parseNaturalLanguageSearch } from '../services/nlpSearch';
import { AvailabilityStatus, DayOfWeek, RoomType } from '../types';

interface AvailabilitySearchPanelProps {
  heading: string;
  subtitle: string;
  showNaturalLanguage?: boolean;
}

export function AvailabilitySearchPanel({
  heading,
  subtitle,
  showNaturalLanguage = true,
}: AvailabilitySearchPanelProps) {
  const { db, openRoomModal } = useClassora();

  const [date, setDate] = useState<string>(() => getDefaultWeekdayDate());
  const [startTime, setStartTime] = useState<string>('10:40');
  const [endTime, setEndTime] = useState<string>('11:35');
  const [buildingCode, setBuildingCode] = useState<string>('ALL');
  const [floorNumber, setFloorNumber] = useState<number | 'ALL'>('ALL');
  const [roomType, setRoomType] = useState<RoomType | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<AvailabilityStatus | 'ALL'>('ALL');
  const [minCapacity, setMinCapacity] = useState<string>('');
  const [requiredEquipment, setRequiredEquipment] = useState<string>('');

  // Natural Language Query state
  const [nlQuery, setNlQuery] = useState<string>('');
  const [nlInterpreted, setNlInterpreted] = useState<string | null>(null);

  // Committed query state (updated immediately on filter changes AND prominently via Search button)
  const [searchTriggerCount, setSearchTriggerCount] = useState(0);

  const dayOfWeek = useMemo(() => dateToDayOfWeek(date), [date]);
  const isWeekend = dayOfWeek === 'WEEKEND';
  const validRange = isValidTimeRange(startTime, endTime);

  const availableFloors = useMemo(() => {
    if (buildingCode === 'SVB') {
      return [0, 1, 2, 3];
    }
    if (buildingCode === 'SMVB') {
      return [0, 1, 2];
    }
    return [0, 1, 2, 3];
  }, [buildingCode]);

  const floorLabel = (n: number) =>
    n === 0 ? 'Ground Floor' : n === 1 ? 'First Floor' : n === 2 ? 'Second Floor' : 'Third Floor';

  const handleBuildingChange = (nextBuilding: string) => {
    setBuildingCode(nextBuilding);
    if (nextBuilding === 'SMVB' && floorNumber === 3) {
      setFloorNumber('ALL');
    }
  };

  const applyPeriodPreset = (start: string, end: string) => {
    setStartTime(start);
    setEndTime(end);
  };

  const handleNaturalLanguageRun = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlQuery.trim()) return;
    const parsed = parseNaturalLanguageSearch(nlQuery);
    setBuildingCode(parsed.buildingCode);
    setFloorNumber(parsed.floorNumber);
    setRoomType(parsed.roomType);
    setDate(parsed.date);
    setStartTime(parsed.startTime);
    setEndTime(parsed.endTime);
    setStatusFilter('ALL');
    setNlInterpreted(parsed.interpretedSummary);
    setSearchTriggerCount((c) => c + 1);
  };

  const allResults = useMemo(() => {
    void searchTriggerCount;
    if (isWeekend || !validRange) return [];
    return searchRoomsAvailability(db.rooms, db.timetableEvents, {
      day: dayOfWeek as DayOfWeek,
      startTime,
      endTime,
      buildingCode,
      floorNumber,
      roomType,
      minCapacity: minCapacity ? Number(minCapacity) : undefined,
      requiredEquipment: requiredEquipment || undefined,
    });
  }, [
    buildingCode,
    dayOfWeek,
    db.rooms,
    db.timetableEvents,
    endTime,
    floorNumber,
    isWeekend,
    minCapacity,
    requiredEquipment,
    roomType,
    searchTriggerCount,
    startTime,
    validRange,
  ]);

  const counts = useMemo(() => {
    return {
      ALL: allResults.length,
      AVAILABLE: allResults.filter((r) => r.status === 'AVAILABLE').length,
      OCCUPIED: allResults.filter((r) => r.status === 'OCCUPIED').length,
      NOT_CONFIGURED: allResults.filter((r) => r.status === 'NOT_CONFIGURED').length,
      INACTIVE: allResults.filter((r) => r.status === 'INACTIVE').length,
    };
  }, [allResults]);

  const visibleResults = useMemo(() => {
    if (statusFilter === 'ALL') return allResults;
    return allResults.filter((r) => r.status === statusFilter);
  }, [allResults, statusFilter]);

  const topRecommendations = useMemo(() => {
    return allResults
      .filter((r) => r.status === 'AVAILABLE')
      .slice(0, 3);
  }, [allResults]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#101828] tracking-tight">
          {heading}
        </h2>
        <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
      </div>

      {/* Natural Language Search Bar */}
      {showNaturalLanguage && (
        <form
          onSubmit={handleNaturalLanguageRun}
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Sparkles className="w-4 h-4 text-[#7C3AED] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={nlQuery}
                onChange={(e) => setNlQuery(e.target.value)}
                placeholder='Ask naturally: "Find an available classroom in SVB on Monday from 10:40 to 11:35"'
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#F7F8FC] border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 text-xs font-semibold text-white bg-[#101828] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Parse & Search
            </button>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Try:</span>
            <button
              type="button"
              onClick={() => setNlQuery('Find an available classroom in SVB on Monday from 10:40 to 11:35')}
              className="text-[#2563EB] hover:underline text-left"
            >
              &ldquo;Available classroom in SVB on Monday from 10:40 to 11:35&rdquo;
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setNlQuery('Free lab in SMVB on Tuesday P3')}
              className="text-[#2563EB] hover:underline text-left"
            >
              &ldquo;Free lab in SMVB on Tuesday P3&rdquo;
            </button>
            {nlInterpreted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#7C3AED] font-medium">
                  Applied: {nlInterpreted}
                </span>
              </>
            )}
          </div>
        </form>
      )}

      {/* Main Availability Filter Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
          <div>
            <label htmlFor="avail-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Date (Mon–Fri)
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="avail-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="avail-start" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Start Time
            </label>
            <input
              id="avail-start"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] font-mono tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="avail-end" className="block text-xs font-semibold text-slate-700 mb-1.5">
              End Time
            </label>
            <input
              id="avail-end"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] font-mono tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="avail-building" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Building
            </label>
            <select
              id="avail-building"
              value={buildingCode}
              onChange={(e) => handleBuildingChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            >
              <option value="ALL">All Buildings (SVB & SMVB)</option>
              {db.buildings.map((b) => (
                <option key={b.id} value={b.code}>
                  {b.code} Block
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="avail-floor" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Floor
            </label>
            <select
              id="avail-floor"
              value={floorNumber}
              onChange={(e) =>
                setFloorNumber(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
              }
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            >
              <option value="ALL">All Floors</option>
              {availableFloors.map((f) => (
                <option key={f} value={f}>
                  {floorLabel(f)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="avail-type" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Room Type
            </label>
            <select
              id="avail-type"
              value={roomType}
              onChange={(e) => setRoomType(e.target.value as RoomType | 'ALL')}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            >
              <option value="ALL">All Room Types</option>
              {Object.entries(ROOM_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* College Period Quick Selectors & Optional Recommendation Constraints */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 mr-1 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>College Periods:</span>
            </span>
            {COLLEGE_PERIODS.filter((p) => !p.isBreak).map((p) => {
              const active = startTime === p.startTime && endTime === p.endTime;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPeriodPreset(p.startTime, p.endTime)}
                  className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                  }`}
                >
                  {p.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="number"
              min={1}
              placeholder="Min capacity (optional)"
              value={minCapacity}
              onChange={(e) => setMinCapacity(e.target.value)}
              className="w-44 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
            <input
              type="text"
              placeholder="Equipment filter (optional)"
              value={requiredEquipment}
              onChange={(e) => setRequiredEquipment(e.target.value)}
              className="w-44 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
            <button
              type="button"
              onClick={() => setSearchTriggerCount((c) => c + 1)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold tracking-wide text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              <span>SEARCH AVAILABLE ROOMS</span>
            </button>
          </div>
        </div>
      </div>

      {/* Validation Warnings */}
      {isWeekend && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-[#D97706] shrink-0" />
          <div>
            The selected date falls on a weekend. Regular academic working days are Monday through Friday. Select a weekday date to inspect timetable-verified availability.
          </div>
        </div>
      )}

      {!validRange && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-[#DC2626] flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <div>End time must be strictly after start time.</div>
        </div>
      )}

      {/* Results Area */}
      {!isWeekend && validRange && (
        <>
          {/* Smart Room Recommendations */}
          {topRecommendations.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between gap-4 mb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#2563EB]" />
                  <h3 className="font-display text-sm font-bold text-[#101828]">
                    Smart Recommended Available Rooms
                  </h3>
                </div>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {dayOfWeek.charAt(0) + dayOfWeek.slice(1).toLowerCase()} · {formatTime12h(startTime)} – {formatTime12h(endTime)}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {topRecommendations.map((item) => (
                  <button
                    key={item.room.id}
                    type="button"
                    onClick={() => openRoomModal(item.room.id)}
                    className="text-left p-4 rounded-lg border border-emerald-200 bg-emerald-50/35 hover:bg-emerald-50/70 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-sm text-[#101828]">
                        {item.room.code}
                      </span>
                      <StatusIndicator status={item.status} compact />
                    </div>
                    <div className="text-xs font-medium text-slate-700 mt-1">
                      {item.room.name} · {item.room.floorLabel}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-2">
                      {item.recommendationReasons.slice(0, 2).join(' · ')}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Status Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
              {(
                [
                  { id: 'ALL', label: `All (${counts.ALL})` },
                  { id: 'AVAILABLE', label: `Available (${counts.AVAILABLE})` },
                  { id: 'OCCUPIED', label: `Occupied (${counts.OCCUPIED})` },
                  { id: 'NOT_CONFIGURED', label: `Not Configured (${counts.NOT_CONFIGURED})` },
                  { id: 'INACTIVE', label: `Inactive (${counts.INACTIVE})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-[#101828] text-white'
                      : 'text-slate-600 hover:text-[#101828]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="text-xs text-slate-500">
              Click any room card to view details and its full daily timetable
            </div>
          </div>

          {/* Room Cards Grid */}
          {visibleResults.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              No rooms match the current building, floor, room type, and status filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {visibleResults.map((res) => {
                const borderColor =
                  res.status === 'AVAILABLE'
                    ? 'border-emerald-200 hover:border-emerald-400'
                    : res.status === 'OCCUPIED'
                      ? 'border-red-200 hover:border-red-400'
                      : res.status === 'NOT_CONFIGURED'
                        ? 'border-amber-200 hover:border-amber-400'
                        : 'border-slate-200 bg-slate-50/70';

                return (
                  <button
                    key={res.room.id}
                    type="button"
                    onClick={() => openRoomModal(res.room.id)}
                    className={`text-left bg-white border rounded-xl p-5 transition-colors flex flex-col justify-between gap-4 ${borderColor}`}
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

                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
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

                      {(res.room.capacity !== undefined || (res.room.equipment && res.room.equipment.length > 0)) && (
                        <div className="mt-2.5 text-xs text-slate-600">
                          {res.room.capacity !== undefined && (
                            <span className="font-mono tabular-nums mr-3">
                              Capacity: {res.room.capacity}
                            </span>
                          )}
                          {res.room.equipment && res.room.equipment.length > 0 && (
                            <span>Equipment: {res.room.equipment.join(', ')}</span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 text-xs">
                      {res.status === 'OCCUPIED' && res.overlappingEvents.length > 0 ? (
                        <div className="text-[#DC2626] font-medium">
                          {res.overlappingEvents[0].sectionName} · {res.overlappingEvents[0].subjectName} ({res.overlappingEvents[0].startTime}–{res.overlappingEvents[0].endTime})
                        </div>
                      ) : res.status === 'AVAILABLE' ? (
                        <div className="text-[#16A34A] font-medium">
                          {res.dayEvents.length === 0
                            ? 'Free all day in configured schedule'
                            : `Free during requested window (${res.dayEvents.length} other slot${res.dayEvents.length > 1 ? 's' : ''} today)`}
                        </div>
                      ) : res.status === 'NOT_CONFIGURED' ? (
                        <div className="text-[#D97706]">
                          Timetable not configured — status unverified
                        </div>
                      ) : (
                        <div className="text-slate-500">Room deactivated by admin</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
