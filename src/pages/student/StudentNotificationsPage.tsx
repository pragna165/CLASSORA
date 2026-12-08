import React, { useMemo, useState } from 'react';
import { Bell, CalendarClock, Check, CheckCheck, MapPin } from 'lucide-react';
import { useClassora } from '../../context/ClassoraContext';
import { formatTime12h, timeToMinutes } from '../../services/availabilityEngine';
import {
  getCurrentMinutesOfDay,
  getDayLabel,
  getSectionTimetable,
  getTodayWeekday,
} from '../../services/studentSchedule';

export function StudentNotificationsPage() {
  const {
    db,
    currentUser,
    studentNotifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    openRoomModal,
    setCurrentPage,
  } = useClassora();

  const [filter, setFilter] = useState<'ALL' | 'UNREAD' | 'SCHEDULE'>('ALL');
  const roomMap = useMemo(() => new Map(db.rooms.map((r) => [r.id, r])), [db.rooms]);

  // Live computed upcoming class reminders for today from real timetable data
  const todayUpcomingClasses = useMemo(() => {
    const today = getTodayWeekday();
    if (today === 'WEEKEND' || !currentUser?.sectionId) return [];
    const nowMins = getCurrentMinutesOfDay();
    return getSectionTimetable(db.timetableEvents, currentUser.sectionId)
      .filter((e) => e.day === today && timeToMinutes(e.endTime) > nowMins)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  }, [currentUser?.sectionId, db.timetableEvents]);

  const filteredNotifications = useMemo(() => {
    if (!currentUser) return [];
    return studentNotifications.filter((n) => {
      const isRead = n.readByUserIds.includes(currentUser.id);
      if (filter === 'UNREAD') return !isRead;
      if (filter === 'SCHEDULE') {
        return n.category === 'TIMETABLE_CHANGE' || n.category === 'ROOM_CHANGE';
      }
      return true;
    });
  }, [currentUser, filter, studentNotifications]);

  if (!currentUser) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
            Notifications & Schedule Alerts
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Real-time alerts from timetable updates, room changes, and your upcoming classes today.
          </p>
        </div>

        {unreadNotificationCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#2563EB] bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap self-start"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark All as Read ({unreadNotificationCount})</span>
          </button>
        )}
      </div>

      {/* Live Upcoming Class Reminders from Real Timetable */}
      {todayUpcomingClasses.length > 0 && (
        <section className="bg-white border border-blue-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#101828]">
              <CalendarClock className="w-4 h-4 text-[#2563EB]" />
              <span>Upcoming Classes Today ({getDayLabel(todayUpcomingClasses[0].day)})</span>
            </div>
            <button
              type="button"
              onClick={() => setCurrentPage('student-timetable')}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Open Timetable
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {todayUpcomingClasses.map((evt) => {
              const rm = roomMap.get(evt.roomId);
              return (
                <div
                  key={evt.id}
                  className="p-3.5 rounded-lg bg-[#F7F8FC] border border-slate-200 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#101828]">{evt.subjectName}</div>
                    <div className="text-slate-500 mt-0.5 font-mono tabular-nums">
                      {formatTime12h(evt.startTime)} – {formatTime12h(evt.endTime)}
                    </div>
                  </div>
                  {rm && (
                    <button
                      type="button"
                      onClick={() => openRoomModal(rm.id)}
                      className="inline-flex items-center gap-1 font-mono font-semibold text-[#2563EB] hover:underline shrink-0"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>{rm.code}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit">
        {(
          [
            { id: 'ALL', label: `All (${studentNotifications.length})` },
            { id: 'UNREAD', label: `Unread (${unreadNotificationCount})` },
            { id: 'SCHEDULE', label: 'Timetable & Room Changes' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              filter === tab.id
                ? 'bg-[#101828] text-white'
                : 'text-slate-600 hover:text-[#101828]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* System Notifications Feed */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {filteredNotifications.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Bell className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-[#101828]">
              {filter === 'UNREAD' ? 'No Unread Notifications' : 'No Notifications Found'}
            </div>
            <p className="text-xs text-slate-500">
              Schedule updates, room changes, and campus notices appear here automatically when administrators modify timetables or rooms.
            </p>
          </div>
        ) : (
          filteredNotifications.map((notif) => {
            const isRead = notif.readByUserIds.includes(currentUser.id);
            const categoryLabel =
              notif.category === 'ROOM_CHANGE'
                ? 'Room Update'
                : notif.category === 'TIMETABLE_CHANGE'
                  ? 'Timetable Change'
                  : notif.category === 'UPCOMING_CLASS'
                    ? 'Upcoming Class'
                    : 'Campus Notice';

            return (
              <div
                key={notif.id}
                className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  !isRead ? 'bg-blue-50/30' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        notif.category === 'ROOM_CHANGE'
                          ? 'text-[#D97706]'
                          : notif.category === 'TIMETABLE_CHANGE'
                            ? 'text-[#2563EB]'
                            : 'text-slate-600'
                      }`}
                    >
                      {categoryLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {new Date(notif.timestamp).toLocaleString()}
                    </span>
                    {!isRead && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#2563EB]">Unread</span>
                      </>
                    )}
                  </div>
                  <div className="text-sm font-bold text-[#101828]">{notif.title}</div>
                  <p className="text-xs text-slate-600">{notif.message}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {notif.relatedRoomId && (
                    <button
                      type="button"
                      onClick={() => openRoomModal(notif.relatedRoomId!)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#2563EB] bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap"
                    >
                      View Room
                    </button>
                  )}
                  {!isRead && (
                    <button
                      type="button"
                      onClick={() => void markNotificationRead(notif.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Read</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
