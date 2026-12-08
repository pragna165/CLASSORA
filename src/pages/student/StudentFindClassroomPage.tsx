import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  Clock,
  Layers,
  Search,
} from 'lucide-react';
import { StatusIndicator } from '../../components/StatusIndicator';
import { useClassora } from '../../context/ClassoraContext';
import { COLLEGE_PERIODS, ROOM_TYPE_LABELS, WORKING_DAYS } from '../../data/seedData';
import {
  dateToDayOfWeek,
  formatTime12h,
  getDefaultWeekdayDate,
  getNextDateForDay,
  isValidTimeRange,
  searchRoomsAvailability,
} from '../../services/availabilityEngine';
import { AvailabilityStatus, DayOfWeek, RoomType } from '../../types';

export function StudentFindClassroomPage() {
  const { db, openRoomModal } = useClassora();

  const [date, setDate] = useState<string>(() => getDefaultWeekdayDate());
  const [selectedDay, setSelectedDay] = useState<DayOfWeek | 'WEEKEND'>(() =>
    dateToDayOfWeek(getDefaultWeekdayDate())
  );
  const [startTime, setStartTime] = useState<string>('10:40');
  const [endTime, setEndTime] = useState<string>('11:35');
  const [buildingCode, setBuildingCode] = useState<string>('ALL');
  const [floorNumber, setFloorNumber] = useState<number | 'ALL'>('ALL');
  const [roomType, setRoomType] = useState<RoomType | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<AvailabilityStatus | 'ALL'>('ALL');

  const isWeekend = selectedDay === 'WEEKEND';
  const validRange = isValidTimeRange(startTime, endTime);

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    setSelectedDay(dateToDayOfWeek(nextDate));
  };

  const handleDaySelect = (nextDay: DayOfWeek) => {
    setSelectedDay(nextDay);
    setDate(getNextDateForDay(nextDay));
  };

  const handleBuildingChange = (nextBld: string) => {
    setBuildingCode(nextBld);
    if (nextBld === 'SMVB' && floorNumber === 3) {
      setFloorNumber('ALL');
    }
  };

  const availableFloors = useMemo(() => {
    if (buildingCode === 'SMVB') return [0, 1, 2];
    return [0, 1, 2, 3];
  }, [buildingCode]);

  const floorLabel = (n: number) =>
    n === 0 ? 'Ground Floor' : n === 1 ? 'First Floor' : n === 2 ? 'Second Floor' : 'Third Floor';

  const allResults = useMemo(() => {
    if (isWeekend || !validRange) return [];
    return searchRoomsAvailability(db.rooms, db.timetableEvents, {
      day: selectedDay as DayOfWeek,
      startTime,
      endTime,
      buildingCode,
      floorNumber,
      roomType,
    });
  }, [buildingCode, db.rooms, db.timetableEvents, endTime, floorNumber, isWeekend, roomType, selectedDay, startTime, validRange]);

  const counts = useMemo(
    () => ({
      ALL: allResults.length,
      AVAILABLE: allResults.filter((r) => r.status === 'AVAILABLE').length,
      OCCUPIED: allResults.filter((r) => r.status === 'OCCUPIED').length,
      NOT_CONFIGURED: allResults.filter((r) => r.status === 'NOT_CONFIGURED').length,
      INACTIVE: allResults.filter((r) => r.status === 'INACTIVE').length,
    }),
    [allResults]
  );

  const visibleResults = useMemo(() => {
    if (statusFilter === 'ALL') return allResults;
    return allResults.filter((r) => r.status === statusFilter);
  }, [allResults, statusFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
          Find a Classroom
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Search verified free classrooms, study spaces, and laboratories across SVB and SMVB for your exact time window.
        </p>
      </div>

      {/* Search Form */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3.5">
          <div>
            <label htmlFor="stu-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Date
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="stu-date"
                type="date"
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full pl-9 pr-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="stu-day" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Day
            </label>
            <select
              id="stu-day"
              value={isWeekend ? 'MONDAY' : selectedDay}
              onChange={(e) => handleDaySelect(e.target.value as DayOfWeek)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            >
              {WORKING_DAYS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="stu-start" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Start Time
            </label>
            <input
              id="stu-start"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label htmlFor="stu-end" className="block text-xs font-semibold text-slate-700 mb-1.5">
              End Time
            </label>
            <input
              id="stu-end"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label htmlFor="stu-bld" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Building
            </label>
            <select
              id="stu-bld"
              value={buildingCode}
              onChange={(e) => handleBuildingChange(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            >
              <option value="ALL">All (SVB & SMVB)</option>
              {db.buildings.map((b) => (
                <option key={b.id} value={b.code}>
                  {b.code} Block
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="stu-floor" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Floor
            </label>
            <select
              id="stu-floor"
              value={floorNumber}
              onChange={(e) =>
                setFloorNumber(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
              }
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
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
            <label htmlFor="stu-type" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Room Type
            </label>
            <select
              id="stu-type"
              value={roomType}
              onChange={(e) => setRoomType(e.target.value as RoomType | 'ALL')}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            >
              <option value="ALL">All Types</option>
              {Object.entries(ROOM_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 mr-1 inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>Periods:</span>
            </span>
            {COLLEGE_PERIODS.filter((p) => !p.isBreak).map((p) => {
              const active = startTime === p.startTime && endTime === p.endTime;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setStartTime(p.startTime);
                    setEndTime(p.endTime);
                  }}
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

          <div className="inline-flex items-center gap-2 text-xs text-slate-500">
            <Search className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>
              Showing full-range availability for{' '}
              <span className="font-mono font-semibold text-[#101828]">
                {formatTime12h(startTime)} – {formatTime12h(endTime)}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Validation States */}
      {isWeekend && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-[#D97706] shrink-0" />
          <span>
            The selected date is on a weekend. Choose Monday–Friday in the Day or Date selector to view timetable-verified classroom availability.
          </span>
        </div>
      )}

      {!validRange && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-[#DC2626] flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>End time must be strictly after start time.</span>
        </div>
      )}

      {/* Results */}
      {!isWeekend && validRange && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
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
              Click any room to view its full daily timetable
            </div>
          </div>

          {visibleResults.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              No rooms match your selected building, floor, room type, and status filters.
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

                const facilitiesText =
                  res.room.equipment && res.room.equipment.length > 0
                    ? res.room.equipment.join(', ')
                    : res.room.capacity !== undefined
                      ? `Capacity: ${res.room.capacity} seats`
                      : 'Facilities: Not Configured';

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

                      <div className="mt-2.5 text-xs text-slate-500">{facilitiesText}</div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 text-xs">
                      {res.status === 'AVAILABLE' ? (
                        <div className="text-[#16A34A] font-medium">
                          Available for {formatTime12h(startTime)} – {formatTime12h(endTime)}
                        </div>
                      ) : res.status === 'OCCUPIED' && res.overlappingEvents[0] ? (
                        <div className="text-[#DC2626] font-medium">
                          Occupied: {res.overlappingEvents[0].sectionName} · {res.overlappingEvents[0].subjectName} ({formatTime12h(res.overlappingEvents[0].startTime)}–{formatTime12h(res.overlappingEvents[0].endTime)})
                        </div>
                      ) : res.status === 'NOT_CONFIGURED' ? (
                        <div className="text-[#D97706]">
                          Timetable Not Configured — availability cannot be assumed
                        </div>
                      ) : (
                        <div className="text-slate-500">Inactive room</div>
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
