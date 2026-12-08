import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarDays, Clock, MapPin } from 'lucide-react';
import { useClassora } from '../../context/ClassoraContext';
import { WORKING_DAYS } from '../../data/seedData';
import { formatTime12h } from '../../services/availabilityEngine';
import {
  buildDayTimeline,
  findNextUpcomingClass,
  getSectionTimetable,
  getTodayWeekday,
} from '../../services/studentSchedule';
import { DayOfWeek } from '../../types';

export function StudentTimetablePage() {
  const { db, currentUser, openRoomModal, setCurrentPage } = useClassora();

  const todayWeekday = getTodayWeekday();
  const defaultDay: DayOfWeek = todayWeekday === 'WEEKEND' ? 'MONDAY' : todayWeekday;

  const [viewMode, setViewMode] = useState<'WEEKLY' | 'DAILY'>('WEEKLY');
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(defaultDay);

  const roomMap = useMemo(() => new Map(db.rooms.map((r) => [r.id, r])), [db.rooms]);

  const studentSection = useMemo(
    () => db.sections.find((s) => s.id === currentUser?.sectionId),
    [currentUser?.sectionId, db.sections]
  );

  const sectionEvents = useMemo(
    () => getSectionTimetable(db.timetableEvents, currentUser?.sectionId),
    [currentUser?.sectionId, db.timetableEvents]
  );

  const nextClass = useMemo(
    () => findNextUpcomingClass(sectionEvents),
    [sectionEvents]
  );

  const homeRoom = studentSection?.defaultRoomId
    ? roomMap.get(studentSection.defaultRoomId)
    : undefined;

  const dailyTimeline = useMemo(() => {
    const dayEvts = sectionEvents.filter((e) => e.day === selectedDay);
    return buildDayTimeline(dayEvts);
  }, [sectionEvents, selectedDay]);

  const hasSection = Boolean(currentUser?.sectionId && studentSection);
  const hasSchedule = sectionEvents.length > 0;

  return (
    <div className="space-y-6">
      {/* Header & View Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
            My Academic Timetable
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span>Course: {currentUser?.courseCode ?? 'Not Assigned'}</span>
            <span aria-hidden="true">·</span>
            <span>Section: {studentSection?.name ?? currentUser?.sectionName ?? 'Not Assigned'}</span>
            <span aria-hidden="true">·</span>
            <span>Year: {studentSection?.year ?? currentUser?.year ?? 'Not Configured'}</span>
            {homeRoom && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => openRoomModal(homeRoom.id)}
                  className="text-[#2563EB] font-semibold hover:underline"
                >
                  Home Room: {homeRoom.code}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setViewMode('WEEKLY')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              viewMode === 'WEEKLY'
                ? 'bg-[#101828] text-white'
                : 'text-slate-600 hover:text-[#101828]'
            }`}
          >
            Weekly View (Mon–Fri)
          </button>
          <button
            type="button"
            onClick={() => setViewMode('DAILY')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              viewMode === 'DAILY'
                ? 'bg-[#101828] text-white'
                : 'text-slate-600 hover:text-[#101828]'
            }`}
          >
            Daily View
          </button>
        </div>
      </div>

      {/* Empty State if Section or Timetable Missing */}
      {!hasSection || !hasSchedule ? (
        <div className="bg-white border border-amber-200 rounded-xl p-10 text-center space-y-3">
          <AlertTriangle className="w-10 h-10 text-[#D97706] mx-auto" />
          <h3 className="font-display text-lg font-bold text-[#101828]">
            {!hasSection
              ? 'Section Not Assigned'
              : `Timetable Not Configured for ${studentSection?.name ?? 'Your Section'}`}
          </h3>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            {!hasSection
              ? 'Your account is not linked to an academic section yet. Contact your Timetable Coordinator to assign your section.'
              : 'No classes or lab sessions have been published for your section yet. CLASSORA never invents missing schedule records.'}
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setCurrentPage('student-find-room')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
            >
              Find an Available Classroom
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage('student-explorer')}
              className="px-4 py-2 text-xs font-semibold text-[#101828] bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Open Room Explorer
            </button>
          </div>
        </div>
      ) : viewMode === 'WEEKLY' ? (
        /* Weekly Mon-Fri Grid */
        <div className="space-y-4">
          {nextClass && (
            <div className="bg-white border border-blue-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#2563EB] shrink-0" />
                <span className="font-semibold text-[#101828]">
                  {nextClass.isOngoing ? 'Ongoing Class:' : 'Next Upcoming Class:'}
                </span>
                <span className="font-bold text-[#2563EB]">{nextClass.event.subjectName}</span>
                <span className="text-slate-500">
                  ({WORKING_DAYS.find((d) => d.id === nextClass.event.day)?.label} ·{' '}
                  {formatTime12h(nextClass.event.startTime)}–{formatTime12h(nextClass.event.endTime)})
                </span>
              </div>
              {roomMap.get(nextClass.event.roomId) && (
                <button
                  type="button"
                  onClick={() => openRoomModal(nextClass.event.roomId)}
                  className="font-mono font-semibold text-[#2563EB] hover:underline self-start sm:self-auto"
                >
                  Locate {roomMap.get(nextClass.event.roomId)?.code}
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
            {WORKING_DAYS.map((day) => {
              const dayEvents = sectionEvents.filter((e) => e.day === day.id);
              const timeline = buildDayTimeline(dayEvents);
              const isToday = todayWeekday === day.id;

              return (
                <section
                  key={day.id}
                  className={`bg-white border rounded-xl overflow-hidden flex flex-col ${
                    isToday ? 'border-[#2563EB]' : 'border-slate-200'
                  }`}
                >
                  <div
                    className={`px-4 py-3 border-b flex items-center justify-between ${
                      isToday
                        ? 'bg-[#2563EB]/5 border-blue-200'
                        : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <CalendarDays
                        className={`w-4 h-4 ${isToday ? 'text-[#2563EB]' : 'text-slate-400'}`}
                      />
                      <span className="font-display text-sm font-bold text-[#101828]">
                        {day.label}
                      </span>
                    </div>
                    {isToday && (
                      <span className="text-[11px] font-semibold text-[#2563EB]">Today</span>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100 flex-1">
                    {timeline.map((slot) => {
                      if (slot.kind === 'BREAK') {
                        return (
                          <div
                            key={slot.id}
                            className="px-4 py-2 bg-slate-50/70 flex items-center justify-between text-[11px] text-slate-400"
                          >
                            <span>Break</span>
                            <span className="font-mono tabular-nums">10:20–10:40</span>
                          </div>
                        );
                      }

                      if (slot.kind === 'FREE' || !slot.event) {
                        return (
                          <div
                            key={slot.id}
                            className="px-4 py-3 flex items-center justify-between text-xs"
                          >
                            <span className="text-[#16A34A] font-medium">
                              Free ({slot.periodLabel})
                            </span>
                            <span className="font-mono tabular-nums text-[11px] text-slate-400">
                              {slot.startTime}–{slot.endTime}
                            </span>
                          </div>
                        );
                      }

                      const evt = slot.event;
                      const rm = roomMap.get(evt.roomId);
                      const isNextEvt = nextClass?.event.id === evt.id;

                      return (
                        <div
                          key={slot.id}
                          className={`p-4 space-y-1.5 ${
                            isNextEvt ? 'bg-blue-50/50' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono font-semibold text-[#2563EB]">
                              {slot.periodLabel} · {evt.startTime}–{evt.endTime}
                            </span>
                            <span
                              className={`font-semibold ${
                                evt.eventType === 'LAB'
                                  ? 'text-[#7C3AED]'
                                  : 'text-slate-500'
                              }`}
                            >
                              {evt.eventType}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-[#101828] leading-snug">
                            {evt.subjectName}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {evt.facultyName ?? 'Faculty: Not Configured'}
                          </div>
                          {rm && (
                            <button
                              type="button"
                              onClick={() => openRoomModal(rm.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[#2563EB] hover:underline pt-0.5"
                            >
                              <MapPin className="w-3 h-3" />
                              <span>
                                {rm.code} · {rm.buildingCode}
                              </span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        /* Daily View */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg self-start w-fit">
            {WORKING_DAYS.map((d) => {
              const isToday = todayWeekday === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDay(d.id)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    selectedDay === d.id
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-600 hover:text-[#101828]'
                  }`}
                >
                  {d.label}
                  {isToday ? ' (Today)' : ''}
                </button>
              );
            })}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 font-semibold text-slate-500">
                    <th className="py-3 px-5">Period & Time</th>
                    <th className="py-3 px-4">Subject / Status</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Faculty</th>
                    <th className="py-3 px-5">Building & Room</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dailyTimeline.map((slot) => {
                    if (slot.kind === 'BREAK') {
                      return (
                        <tr key={slot.id} className="bg-slate-50/80 text-slate-500">
                          <td className="py-2.5 px-5 font-mono tabular-nums">
                            BREAK · {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                          </td>
                          <td colSpan={4} className="py-2.5 px-4 font-medium">
                            Morning Break
                          </td>
                        </tr>
                      );
                    }

                    if (slot.kind === 'FREE' || !slot.event) {
                      return (
                        <tr key={slot.id}>
                          <td className="py-3.5 px-5 font-mono tabular-nums text-slate-600">
                            {slot.periodLabel} · {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-[#16A34A]">
                            Free Period
                          </td>
                          <td className="py-3.5 px-4 text-slate-400">—</td>
                          <td className="py-3.5 px-4 text-slate-400">—</td>
                          <td className="py-3.5 px-5 text-slate-400">Open time</td>
                        </tr>
                      );
                    }

                    const evt = slot.event;
                    const rm = roomMap.get(evt.roomId);
                    const isNext = nextClass?.event.id === evt.id;

                    return (
                      <tr key={slot.id} className={isNext ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'}>
                        <td className="py-3.5 px-5 font-mono tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-[#2563EB]">{slot.periodLabel}</div>
                          <div className="text-slate-600">
                            {formatTime12h(evt.startTime)} – {formatTime12h(evt.endTime)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-[#101828] text-sm">
                            {evt.subjectName}
                          </div>
                          {evt.subjectCode && (
                            <div className="font-mono text-[11px] text-slate-500">
                              {evt.subjectCode}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-700">
                          {evt.eventType === 'LAB' ? 'Lab Session' : evt.eventType}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          {evt.facultyName ?? 'Not Configured'}
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          {rm ? (
                            <button
                              type="button"
                              onClick={() => openRoomModal(rm.id)}
                              className="inline-flex items-center gap-1.5 font-semibold text-[#2563EB] hover:underline"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              <span>
                                {rm.code} ({rm.buildingCode} · {rm.floorLabel})
                              </span>
                            </button>
                          ) : (
                            <span className="text-[#D97706]">Not Configured</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
