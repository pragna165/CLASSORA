import React, { useMemo, useState } from 'react';
import { CalendarClock, Edit2, Plus, Trash2, X } from 'lucide-react';
import { useClassora } from '../context/ClassoraContext';
import { COLLEGE_PERIODS, WORKING_DAYS } from '../data/seedData';
import { formatTime12h, timeToMinutes } from '../services/availabilityEngine';
import { DayOfWeek, EventType, TimetableEvent } from '../types';

export function TimetableManagementPage() {
  const { db, addTimetableEvent, updateTimetableEvent, deleteTimetableEvent } = useClassora();

  const [selectedCourseId, setSelectedCourseId] = useState<string>('ALL');
  const [selectedSectionId, setSelectedSectionId] = useState<string>(db.sections[0]?.id ?? '');
  const [selectedDayFilter, setSelectedDayFilter] = useState<DayOfWeek | 'ALL'>('ALL');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formSectionId, setFormSectionId] = useState<string>(db.sections[0]?.id ?? '');
  const [formDay, setFormDay] = useState<DayOfWeek>('MONDAY');
  const [formSubject, setFormSubject] = useState<string>('');
  const [formSubjectCode, setFormSubjectCode] = useState<string>('');
  const [formFaculty, setFormFaculty] = useState<string>('');
  const [formStart, setFormStart] = useState<string>('08:30');
  const [formEnd, setFormEnd] = useState<string>('09:25');
  const [formRoomId, setFormRoomId] = useState<string>(db.rooms.find((r) => r.isActive)?.id ?? '');
  const [formEventType, setFormEventType] = useState<EventType>('LECTURE');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const visibleSections = useMemo(() => {
    if (selectedCourseId === 'ALL') return db.sections;
    return db.sections.filter((s) => s.courseId === selectedCourseId);
  }, [db.sections, selectedCourseId]);

  const filteredEvents = useMemo(() => {
    return db.timetableEvents
      .filter((e) => {
        if (selectedSectionId !== 'ALL' && e.sectionId !== selectedSectionId) return false;
        if (selectedDayFilter !== 'ALL' && e.day !== selectedDayFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const dayOrder = WORKING_DAYS.findIndex((d) => d.id === a.day) - WORKING_DAYS.findIndex((d) => d.id === b.day);
        if (dayOrder !== 0) return dayOrder;
        return timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
      });
  }, [db.timetableEvents, selectedDayFilter, selectedSectionId]);

  const roomMap = useMemo(() => new Map(db.rooms.map((r) => [r.id, r])), [db.rooms]);

  const handleCourseChange = (courseId: string) => {
    setSelectedCourseId(courseId);
    const matching = courseId === 'ALL' ? db.sections : db.sections.filter((s) => s.courseId === courseId);
    if (matching[0]) {
      setSelectedSectionId(matching[0].id);
      setFormSectionId(matching[0].id);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setFormSubject('');
    setFormSubjectCode('');
    setFormFaculty('');
    setFormStart('08:30');
    setFormEnd('09:25');
    setFormEventType('LECTURE');
    setFeedback(null);
  };

  const startEdit = (evt: TimetableEvent) => {
    setEditingId(evt.id);
    setFormSectionId(evt.sectionId);
    setFormDay(evt.day);
    setFormSubject(evt.subjectName);
    setFormSubjectCode(evt.subjectCode ?? '');
    setFormFaculty(evt.facultyName ?? '');
    setFormStart(evt.startTime);
    setFormEnd(evt.endTime);
    setFormRoomId(evt.roomId);
    setFormEventType(evt.eventType);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const sec = db.sections.find((s) => s.id === formSectionId);
    if (!sec) {
      setFeedback({ type: 'error', text: 'Please select a valid section.' });
      return;
    }

    if (editingId) {
      const existing = db.timetableEvents.find((ev) => ev.id === editingId);
      if (!existing) return;
      const res = await updateTimetableEvent({
        ...existing,
        sectionId: sec.id,
        sectionName: sec.name,
        subjectName: formSubject.trim(),
        subjectCode: formSubjectCode.trim() || undefined,
        facultyName: formFaculty.trim() || undefined,
        day: formDay,
        startTime: formStart,
        endTime: formEnd,
        roomId: formRoomId,
        eventType: formEventType,
      });
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Failed to update event.' });
      } else {
        setFeedback({ type: 'success', text: 'Timetable slot updated and availability recalculated.' });
        setEditingId(null);
        setFormSubject('');
      }
    } else {
      const res = await addTimetableEvent({
        sectionId: sec.id,
        sectionName: sec.name,
        subjectName: formSubject.trim(),
        subjectCode: formSubjectCode.trim() || undefined,
        facultyName: formFaculty.trim() || undefined,
        day: formDay,
        startTime: formStart,
        endTime: formEnd,
        roomId: formRoomId,
        eventType: formEventType,
        source: 'MANUAL',
      });
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Failed to add timetable event.' });
      } else {
        setFeedback({ type: 'success', text: 'Timetable event saved and reflected in faculty searches.' });
        setFormSubject('');
        setFormSubjectCode('');
      }
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
          Weekly Timetable Editor
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Create, edit, or delete lectures and lab room assignments. Double-bookings, section overlaps, inactive rooms, and invalid time ranges are blocked automatically.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Add / Edit Event Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-display text-base font-bold text-[#101828] flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#2563EB]" />
              <span>{editingId ? 'Edit Timetable Event' : 'Schedule New Session'}</span>
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-slate-500 hover:text-[#101828] inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Section</label>
              <select
                value={formSectionId}
                onChange={(e) => setFormSectionId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {db.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.courseCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Day</label>
              <select
                value={formDay}
                onChange={(e) => setFormDay(e.target.value as DayOfWeek)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {WORKING_DAYS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Subject Name</label>
            <input
              type="text"
              required
              value={formSubject}
              onChange={(e) => setFormSubject(e.target.value)}
              placeholder="e.g., DBMS Lab or Machine Learning"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Subject Code (opt)
              </label>
              <input
                type="text"
                value={formSubjectCode}
                onChange={(e) => setFormSubjectCode(e.target.value)}
                placeholder="CS301L"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Event Type</label>
              <select
                value={formEventType}
                onChange={(e) => setFormEventType(e.target.value as EventType)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                <option value="LECTURE">Lecture</option>
                <option value="LAB">Laboratory / Practical</option>
                <option value="SEMINAR">Seminar</option>
                <option value="TUTORIAL">Tutorial</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Quick College Period Preset
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COLLEGE_PERIODS.filter((p) => !p.isBreak).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setFormStart(p.startTime);
                    setFormEnd(p.endTime);
                  }}
                  className="px-2 py-1 text-[11px] font-mono bg-slate-100 hover:bg-slate-200 rounded text-slate-700"
                >
                  {p.id}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setFormStart('10:40');
                  setFormEnd('12:30');
                }}
                className="px-2 py-1 text-[11px] font-mono bg-violet-50 hover:bg-violet-100 rounded text-[#7C3AED]"
              >
                P3–P4 Lab
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormStart('08:30');
                  setFormEnd('10:20');
                }}
                className="px-2 py-1 text-[11px] font-mono bg-violet-50 hover:bg-violet-100 rounded text-[#7C3AED]"
              >
                P1–P2 Lab
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Start Time</label>
              <input
                type="time"
                required
                value={formStart}
                onChange={(e) => setFormStart(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">End Time</label>
              <input
                type="time"
                required
                value={formEnd}
                onChange={(e) => setFormEnd(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Assigned Room (Actual Room Used)
            </label>
            <select
              value={formRoomId}
              onChange={(e) => setFormRoomId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {db.rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name} {!r.isActive ? '(INACTIVE)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Faculty Name (optional)
            </label>
            <input
              type="text"
              value={formFaculty}
              onChange={(e) => setFormFaculty(e.target.value)}
              placeholder="e.g., Prof. Arvind Menon"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
            />
          </div>

          {feedback && (
            <div
              className={`p-3 rounded-lg text-xs font-medium border ${
                feedback.type === 'error'
                  ? 'bg-red-50 border-red-200 text-[#DC2626]'
                  : 'bg-emerald-50 border-emerald-200 text-[#16A34A]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{editingId ? 'Save Changes' : 'Save Timetable Event'}</span>
          </button>
        </form>

        {/* Right: Filterable Timetable Schedule Table */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedCourseId}
                onChange={(e) => handleCourseChange(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium bg-[#F7F8FC] border border-slate-200 rounded-lg"
              >
                <option value="ALL">All Courses</option>
                {db.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}
                  </option>
                ))}
              </select>

              <select
                value={selectedSectionId}
                onChange={(e) => setSelectedSectionId(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium bg-[#F7F8FC] border border-slate-200 rounded-lg"
              >
                <option value="ALL">All Sections</option>
                {visibleSections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedDayFilter}
                onChange={(e) => setSelectedDayFilter(e.target.value as DayOfWeek | 'ALL')}
                className="px-3 py-1.5 text-xs font-medium bg-[#F7F8FC] border border-slate-200 rounded-lg"
              >
                <option value="ALL">All Working Days</option>
                {WORKING_DAYS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <span className="font-mono tabular-nums text-xs text-slate-500">
              {filteredEvents.length} scheduled events
            </span>
          </div>

          {filteredEvents.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No timetable events configured for this filter. Use the editor on the left or import a .docx file to populate schedules.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                    <th className="py-3 px-4">Day & Time</th>
                    <th className="py-3 px-4">Section</th>
                    <th className="py-3 px-4">Subject & Type</th>
                    <th className="py-3 px-4">Assigned Room</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredEvents.map((evt) => {
                    const room = roomMap.get(evt.roomId);
                    return (
                      <tr key={evt.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-semibold text-[#101828]">
                            {evt.day.charAt(0) + evt.day.slice(1).toLowerCase()}
                          </div>
                          <div className="font-mono tabular-nums text-slate-500 mt-0.5">
                            {formatTime12h(evt.startTime)} – {formatTime12h(evt.endTime)}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#101828] whitespace-nowrap">
                          {evt.sectionName}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#101828]">{evt.subjectName}</div>
                          <div className="text-slate-500 mt-0.5">
                            {evt.eventType}
                            {evt.facultyName ? ` · ${evt.facultyName}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-mono font-semibold text-[#2563EB]">
                            {room?.code ?? evt.roomId}
                          </span>
                          <div className="text-slate-500">{room?.name}</div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => startEdit(evt)}
                            className="p-1.5 text-slate-500 hover:text-[#2563EB] rounded"
                            title="Edit event"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await deleteTimetableEvent(evt.id);
                              if (!res.ok) {
                                setFeedback({ type: 'error', text: res.error ?? 'Could not remove event.' });
                              } else if (editingId === evt.id) {
                                resetForm();
                              }
                            }}
                            className="p-1.5 text-slate-500 hover:text-[#DC2626] rounded ml-1"
                            title="Delete event"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
