import React, { useState } from 'react';
import { Building2, Clock, Layers, MapPin, X } from 'lucide-react';
import { ROOM_TYPE_LABELS, WORKING_DAYS } from '../data/seedData';
import { useClassora } from '../context/ClassoraContext';
import { formatTime12h, timeToMinutes } from '../services/availabilityEngine';
import { DayOfWeek } from '../types';

export function RoomDetailModal() {
  const { db, selectedRoomIdForModal, openRoomModal, currentUser, setCurrentPage } = useClassora();
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('MONDAY');

  if (!selectedRoomIdForModal) return null;

  const room = db.rooms.find((r) => r.id === selectedRoomIdForModal);
  if (!room) return null;

  const dayEvents = db.timetableEvents
    .filter((e) => e.roomId === room.id && e.day === selectedDay)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const weeklyEventsCount = db.timetableEvents.filter((e) => e.roomId === room.id).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/50 backdrop-blur-[2px] p-4"
      onClick={() => openRoomModal(null)}
    >
      <div
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span>{room.buildingCode} Block</span>
              <span aria-hidden="true">·</span>
              <span>{room.floorLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{ROOM_TYPE_LABELS[room.roomType] ?? room.roomType}</span>
            </div>
            <h2 className="mt-1 text-xl font-bold text-[#101828] font-display">
              {room.code} — {room.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => openRoomModal(null)}
            className="p-2 text-slate-500 hover:text-[#101828] hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="Close room details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Room facts strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-100">
            <div>
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                <span>Building</span>
              </div>
              <div className="mt-1 text-sm font-semibold text-[#101828]">{room.buildingCode}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span>Floor</span>
              </div>
              <div className="mt-1 text-sm font-semibold text-[#101828]">{room.floorLabel}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                <span>Status</span>
              </div>
              <div className="mt-1 text-sm font-semibold text-[#101828]">
                {!room.isActive
                  ? 'Inactive'
                  : room.timetableConfigured || weeklyEventsCount > 0
                    ? 'Active · Configured'
                    : 'Not Configured'}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Weekly Sessions</span>
              </div>
              <div className="mt-1 text-sm font-semibold font-mono tabular-nums text-[#101828]">
                {weeklyEventsCount}
              </div>
            </div>
          </div>

          {/* Optional capacity & equipment if configured by Admin */}
          {(room.capacity !== undefined || (room.equipment && room.equipment.length > 0) || room.notes) && (
            <div className="space-y-2 pb-4 border-b border-slate-100 text-sm">
              {room.capacity !== undefined && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Configured Capacity</span>
                  <span className="font-mono tabular-nums font-medium text-[#101828]">
                    {room.capacity} seats
                  </span>
                </div>
              )}
              {room.equipment && room.equipment.length > 0 && (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-500">Configured Equipment</span>
                  <span className="font-medium text-[#101828] text-right">
                    {room.equipment.join(', ')}
                  </span>
                </div>
              )}
              {room.notes && (
                <div className="text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200/70">
                  {room.notes}
                </div>
              )}
            </div>
          )}

          {/* Daily Timetable */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-sm font-semibold text-[#101828]">Daily Room Timetable</h3>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {WORKING_DAYS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDay(d.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      selectedDay === d.id
                        ? 'bg-white text-[#101828] shadow-sm'
                        : 'text-slate-600 hover:text-[#101828]'
                    }`}
                  >
                    {d.short}
                  </button>
                ))}
              </div>
            </div>

            {!room.isActive ? (
              <div className="py-8 text-center border border-slate-200 rounded-lg bg-slate-50 text-sm text-slate-600">
                This room is currently marked Inactive by administration.
              </div>
            ) : !room.timetableConfigured && weeklyEventsCount === 0 ? (
              <div className="py-8 px-4 text-center border border-amber-200 rounded-lg bg-amber-50/50 text-sm text-amber-800">
                Timetable records for {room.code} are not yet configured. Availability cannot be guaranteed from missing records.
              </div>
            ) : dayEvents.length === 0 ? (
              <div className="py-8 text-center border border-slate-200 rounded-lg bg-emerald-50/40 text-sm text-[#16A34A] font-medium">
                No classes or labs scheduled in {room.code} on {selectedDay.charAt(0) + selectedDay.slice(1).toLowerCase()}.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                {dayEvents.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <div>
                      <div className="font-semibold text-[#101828]">{evt.subjectName}</div>
                      <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                        <span>{evt.sectionName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{evt.eventType}</span>
                        {evt.facultyName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{evt.facultyName}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-xs font-semibold text-[#2563EB] whitespace-nowrap">
                      {formatTime12h(evt.startTime)} – {formatTime12h(evt.endTime)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-slate-50 border-t border-slate-200">
          <span className="text-xs text-slate-500">
            College hours: 8:30 AM – 12:30 PM (Mon–Fri)
          </span>
          <div className="flex items-center gap-2">
            {currentUser?.role === 'ADMIN' && (
              <button
                type="button"
                onClick={() => {
                  openRoomModal(null);
                  setCurrentPage('timetable-management');
                }}
                className="px-3.5 py-2 text-xs font-semibold text-[#2563EB] hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap"
              >
                Edit Timetable
              </button>
            )}
            <button
              type="button"
              onClick={() => openRoomModal(null)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#101828] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
