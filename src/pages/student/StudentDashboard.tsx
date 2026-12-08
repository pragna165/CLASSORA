import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  CalendarDays,
  Clock,
  DoorOpen,
  MapPin,
  Search,
} from 'lucide-react';
import { useClassora } from '../../context/ClassoraContext';
import {
  formatTime12h,
  searchRoomsAvailability,
} from '../../services/availabilityEngine';
import {
  buildDayTimeline,
  countRemainingWeeklyClasses,
  findNextUpcomingClass,
  formatDisplayDate,
  getActiveSearchWindow,
  getDayLabel,
  getSectionTimetable,
  getTodayWeekday,
} from '../../services/studentSchedule';

export function StudentDashboard() {
  const {
    db,
    currentUser,
    setCurrentPage,
    openRoomModal,
    unreadNotificationCount,
  } = useClassora();

  const todayWeekday = getTodayWeekday();
  const formattedDate = useMemo(() => formatDisplayDate(), []);
  const activeWindow = useMemo(() => getActiveSearchWindow(), []);

  const roomMap = useMemo(() => new Map(db.rooms.map((r) => [r.id, r])), [db.rooms]);

  const sectionEvents = useMemo(
    () => getSectionTimetable(db.timetableEvents, currentUser?.sectionId),
    [currentUser?.sectionId, db.timetableEvents]
  );

  const isSectionConfigured = Boolean(currentUser?.sectionId) && sectionEvents.length > 0;

  const todaysClasses = useMemo(() => {
    if (todayWeekday === 'WEEKEND') return [];
    return sectionEvents.filter((e) => e.day === todayWeekday);
  }, [sectionEvents, todayWeekday]);

  const todayTimeline = useMemo(
    () => (todayWeekday === 'WEEKEND' ? [] : buildDayTimeline(todaysClasses)),
    [todayWeekday, todaysClasses]
  );

  const nextClass = useMemo(
    () => findNextUpcomingClass(sectionEvents),
    [sectionEvents]
  );

  const upcomingCount = useMemo(
    () => countRemainingWeeklyClasses(sectionEvents),
    [sectionEvents]
  );

  const freeRoomsNow = useMemo(() => {
    return searchRoomsAvailability(db.rooms, db.timetableEvents, {
      day: activeWindow.day,
      startTime: activeWindow.startTime,
      endTime: activeWindow.endTime,
    }).filter((r) => r.status === 'AVAILABLE');
  }, [activeWindow.day, activeWindow.endTime, activeWindow.startTime, db.rooms, db.timetableEvents]);

  const nextClassRoom = nextClass ? roomMap.get(nextClass.event.roomId) : undefined;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-slate-500">
            <span>{formattedDate}</span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span className="text-[#2563EB] font-semibold">
              {currentUser?.courseCode ?? 'Not Configured'} · {currentUser?.sectionName ?? 'Section Unassigned'}
            </span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#101828] tracking-tight">
            Welcome back, {currentUser?.name ?? 'Student'}!
          </h2>
          <p className="text-sm text-slate-600">
            Your campus, your classrooms, all in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setCurrentPage('student-timetable')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#101828] bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <CalendarDays className="w-4 h-4 text-[#2563EB]" />
            <span>My Timetable</span>
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage('student-find-room')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            <span>Find a Classroom</span>
          </button>
        </div>
      </section>

      {/* 4 Live Calculated Statistics Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Today's Classes */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Today&apos;s Classes</span>
            <CalendarDays className="w-4 h-4 text-[#2563EB]" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#101828]">
            {!currentUser?.sectionId || !isSectionConfigured
              ? 'Not Configured'
              : todayWeekday === 'WEEKEND'
                ? '0'
                : todaysClasses.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {!isSectionConfigured
              ? `No schedule configured for ${currentUser?.sectionName ?? 'section'}`
              : todayWeekday === 'WEEKEND'
                ? 'Weekend — no regular classes'
                : `${todaysClasses.filter((c) => c.eventType === 'LAB').length} lab · ${todaysClasses.filter((c) => c.eventType !== 'LAB').length} lecture/seminar`}
          </div>
        </div>

        {/* 2. Next Class */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Next Class</span>
            <Clock className="w-4 h-4 text-[#7C3AED]" />
          </div>
          {nextClass ? (
            <>
              <div className="mt-2 font-display text-base font-bold text-[#101828] truncate">
                {nextClass.event.subjectName}
              </div>
              <div className="mt-1 text-xs text-slate-600 flex items-center gap-1.5 flex-wrap">
                <span className="font-mono tabular-nums text-[#2563EB] font-semibold">
                  {nextClass.isToday ? 'Today' : getDayLabel(nextClass.event.day)} · {formatTime12h(nextClass.event.startTime)}
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => nextClassRoom && openRoomModal(nextClassRoom.id)}
                  className="font-mono font-semibold text-[#101828] hover:text-[#2563EB] underline-offset-2 hover:underline"
                >
                  {nextClassRoom?.code ?? 'Room'}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="mt-2 font-mono text-xl font-bold text-[#D97706]">
                Not Configured
              </div>
              <div className="mt-1 text-xs text-slate-500">
                No timetable sessions assigned yet
              </div>
            </>
          )}
        </div>

        {/* 3. Free Classrooms */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Free Classrooms</span>
            <DoorOpen className="w-4 h-4 text-[#16A34A]" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#16A34A]">
            {freeRoomsNow.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 truncate">
            {activeWindow.label}
          </div>
        </div>

        {/* 4. Upcoming Classes */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Upcoming Classes</span>
            <Bell className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#101828]">
            {isSectionConfigured ? upcomingCount : 'Not Configured'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {isSectionConfigured
              ? `Remaining sessions this week (${sectionEvents.length} total/wk)`
              : 'Awaiting timetable setup'}
          </div>
        </div>
      </section>

      {/* Main Content Split: Today's Schedule + Free Classrooms & Shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Today's Schedule */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#101828]">
                {todayWeekday === 'WEEKEND'
                  ? 'Today’s Schedule (Weekend)'
                  : `Today’s Schedule · ${getDayLabel(todayWeekday)}`}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {currentUser?.sectionName
                  ? `Section ${currentUser.sectionName} (${currentUser.courseCode})`
                  : 'No section assigned'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCurrentPage('student-timetable')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
            >
              <span>Full Timetable</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!isSectionConfigured ? (
            <div className="p-8 text-center space-y-2">
              <AlertTriangle className="w-8 h-8 text-[#D97706] mx-auto" />
              <div className="text-sm font-semibold text-[#101828]">
                Timetable Not Configured for {currentUser?.sectionName ?? 'Your Section'}
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                No timetable records have been published for your section yet. You can still search available rooms or explore campus blocks.
              </p>
            </div>
          ) : todayWeekday === 'WEEKEND' ? (
            <div className="p-8 text-center space-y-2">
              <CalendarDays className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-semibold text-[#101828]">No Classes Today</div>
              <p className="text-xs text-slate-500">
                College classes run Monday to Friday. Open My Timetable to review your weekly schedule.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {todayTimeline.map((slot) => {
                if (slot.kind === 'BREAK') {
                  return (
                    <div
                      key={slot.id}
                      className="px-6 py-2.5 bg-slate-50/80 flex items-center justify-between text-xs text-slate-500"
                    >
                      <span className="font-medium">Morning Break</span>
                      <span className="font-mono tabular-nums">
                        {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                      </span>
                    </div>
                  );
                }

                if (slot.kind === 'FREE' || !slot.event) {
                  return (
                    <div
                      key={slot.id}
                      className="px-6 py-3.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#16A34A]">Free Period</span>
                        <span className="text-slate-400 mx-2">·</span>
                        <span className="text-slate-500">{slot.periodLabel}</span>
                      </div>
                      <span className="font-mono tabular-nums text-slate-500">
                        {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                      </span>
                    </div>
                  );
                }

                const evt = slot.event;
                const rm = roomMap.get(evt.roomId);
                const isNext = nextClass?.event.id === evt.id;

                return (
                  <div
                    key={slot.id}
                    className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isNext ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-[#2563EB]">
                          {slot.periodLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{evt.eventType}</span>
                        {isNext && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#2563EB]">
                              {nextClass.isOngoing ? 'In Progress' : 'Up Next'}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="mt-1 text-sm font-bold text-[#101828]">
                        {evt.subjectName}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        Faculty: {evt.facultyName ?? 'Not Configured'}
                      </div>
                    </div>

                    <div className="sm:text-right flex sm:flex-col items-center sm:items-end justify-between gap-2">
                      <div className="font-mono tabular-nums text-xs font-semibold text-[#101828]">
                        {formatTime12h(evt.startTime)} – {formatTime12h(evt.endTime)}
                      </div>
                      {rm && (
                        <button
                          type="button"
                          onClick={() => openRoomModal(rm.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>
                            {rm.code} ({rm.buildingCode} · {rm.floorLabel})
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Free Rooms Right Now + Quick Links */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#101828]">
                  Available Rooms Snapshot
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{activeWindow.label}</p>
              </div>
              <button
                type="button"
                onClick={() => setCurrentPage('student-find-room')}
                className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
              >
                Search All
              </button>
            </div>

            {freeRoomsNow.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 border border-slate-100 rounded-lg">
                No verified available rooms found for this time window.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {freeRoomsNow.slice(0, 5).map((res) => (
                  <button
                    key={res.room.id}
                    type="button"
                    onClick={() => openRoomModal(res.room.id)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 px-2 rounded-lg transition-colors"
                  >
                    <div>
                      <div className="font-mono text-xs font-bold text-[#101828]">
                        {res.room.code}
                        <span className="font-sans font-normal text-slate-600 ml-2">
                          {res.room.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {res.room.buildingCode} · {res.room.floorLabel}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#16A34A] whitespace-nowrap">
                      Available
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#101828]">
              Quick Campus Access
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setCurrentPage('student-explorer')}
                className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:border-[#2563EB] text-left transition-colors"
              >
                <div>
                  <div className="text-xs font-semibold text-[#101828]">Room Explorer</div>
                  <div className="text-[11px] text-slate-500">SVB & SMVB floors</div>
                </div>
                <Building2 className="w-4 h-4 text-[#2563EB]" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage('student-notifications')}
                className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:border-[#2563EB] text-left transition-colors"
              >
                <div>
                  <div className="text-xs font-semibold text-[#101828]">Notifications</div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {unreadNotificationCount} unread
                  </div>
                </div>
                <Bell className="w-4 h-4 text-[#7C3AED]" />
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
