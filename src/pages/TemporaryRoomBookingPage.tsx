import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Loader2,
  XCircle,
} from 'lucide-react';
import { useClassora } from '../context/ClassoraContext';
import { ROOM_TYPE_LABELS } from '../data/seedData';
import { ApiClientError, apiClient } from '../services/apiClient';
import {
  dateToDayOfWeek,
  formatTime12h,
  getDefaultWeekdayDate,
  isValidTimeRange,
} from '../services/availabilityEngine';
import { BookingStatus, RoomAvailabilityResult, RoomBooking } from '../types';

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

function StatusBadge({ status }: { status: BookingStatus }) {
  if (status === 'APPROVED') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold rounded-md bg-emerald-50 text-[#16A34A] border border-emerald-200">
        <CheckCircle2 className="w-3 h-3" />
        Approved
      </span>
    );
  }
  if (status === 'REJECTED') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold rounded-md bg-red-50 text-[#DC2626] border border-red-200">
        <XCircle className="w-3 h-3" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold rounded-md bg-amber-50 text-[#D97706] border border-amber-200">
      <Clock className="w-3 h-3" />
      Pending Review
    </span>
  );
}

export function TemporaryRoomBookingPage() {
  const { db, currentUser, isSyncing, createRoomBooking, reviewRoomBooking, openRoomModal } =
    useClassora();

  const isAdmin = currentUser?.role === 'ADMIN';
  const bookings = useMemo(() => db.bookings ?? [], [db.bookings]);

  const [date, setDate] = useState<string>(() => getDefaultWeekdayDate());
  const [startTime, setStartTime] = useState<string>('10:40');
  const [endTime, setEndTime] = useState<string>('11:35');
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [purpose, setPurpose] = useState<string>('');

  const [availableRooms, setAvailableRooms] = useState<RoomAvailabilityResult[]>([]);
  const [isCheckingRooms, setIsCheckingRooms] = useState<boolean>(false);
  const [slotNotice, setSlotNotice] = useState<string | null>(null);
  const [submitFeedback, setSubmitFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'ALL'>('ALL');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewFeedback, setReviewFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const refreshAvailableRooms = useCallback(
    async (targetDate: string, targetStart: string, targetEnd: string) => {
      if (!targetDate || !isValidCalendarDate(targetDate)) {
        setAvailableRooms([]);
        setSelectedRoomId('');
        setSlotNotice('Select a valid Monday–Friday calendar date to load available rooms.');
        return;
      }
      if (dateToDayOfWeek(targetDate) === 'WEEKEND') {
        setAvailableRooms([]);
        setSelectedRoomId('');
        setSlotNotice(
          'Selected date falls on a weekend. Bookings can only be scheduled Monday through Friday.'
        );
        return;
      }
      if (
        !TIME_PATTERN.test(targetStart) ||
        !TIME_PATTERN.test(targetEnd) ||
        !isValidTimeRange(targetStart, targetEnd)
      ) {
        setAvailableRooms([]);
        setSelectedRoomId('');
        setSlotNotice('End time must be strictly later than start time.');
        return;
      }

      setIsCheckingRooms(true);
      setSlotNotice(null);
      try {
        const res = await apiClient.availability.search({
          date: targetDate,
          startTime: targetStart,
          endTime: targetEnd,
          buildingCode: 'ALL',
        });
        const eligible = res.results
          .filter(
            (r) => r.status === 'AVAILABLE' && r.room.isActive && r.room.timetableConfigured
          )
          .sort((a, b) => a.room.code.localeCompare(b.room.code));
        setAvailableRooms(eligible);
        setSelectedRoomId((prev) =>
          eligible.some((r) => r.room.id === prev) ? prev : eligible[0]?.room.id ?? ''
        );
        if (eligible.length === 0) {
          setSlotNotice(
            'All configured rooms are occupied by scheduled classes or approved bookings during this window.'
          );
        }
      } catch (err) {
        const msg =
          err instanceof ApiClientError
            ? err.message
            : 'Unable to check room availability.';
        setAvailableRooms([]);
        setSelectedRoomId('');
        setSlotNotice(msg);
      } finally {
        setIsCheckingRooms(false);
      }
    },
    []
  );

  useEffect(() => {
    void refreshAvailableRooms(date, startTime, endTime);
  }, [date, startTime, endTime, refreshAvailableRooms]);

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitFeedback(null);

    if (!selectedRoomId) {
      setSubmitFeedback({
        type: 'error',
        message: 'Please select an available room for the requested time window.',
      });
      return;
    }
    if (purpose.trim().length < 3) {
      setSubmitFeedback({
        type: 'error',
        message: 'Please enter a booking purpose (at least 3 characters).',
      });
      return;
    }

    const res = await createRoomBooking({
      roomId: selectedRoomId,
      date,
      startTime,
      endTime,
      purpose: purpose.trim(),
    });

    if (!res.ok) {
      setSubmitFeedback({
        type: 'error',
        message: res.error ?? 'Failed to submit booking request.',
      });
      return;
    }

    setPurpose('');
    setSubmitFeedback({
      type: 'success',
      message: `Temporary room booking request submitted for ${res.booking?.roomCode ?? 'room'} (${date} · ${formatTime12h(startTime)}–${formatTime12h(endTime)}). Awaiting Admin review.`,
    });
    await refreshAvailableRooms(date, startTime, endTime);
  };

  const handleReview = async (booking: RoomBooking, status: 'APPROVED' | 'REJECTED') => {
    setReviewFeedback(null);
    const res = await reviewRoomBooking({
      id: booking.id,
      status,
      reviewNote: reviewNotes[booking.id]?.trim() || undefined,
    });
    if (!res.ok) {
      setReviewFeedback({
        type: 'error',
        message: res.error ?? 'Could not review booking request.',
      });
      return;
    }

    setReviewFeedback({
      type: 'success',
      message: `Booking request for ${booking.roomCode} (${booking.date}) was ${status.toLowerCase()}.`,
    });
    await refreshAvailableRooms(date, startTime, endTime);
  };

  const counts = useMemo(
    () => ({
      ALL: bookings.length,
      PENDING: bookings.filter((b) => b.status === 'PENDING').length,
      APPROVED: bookings.filter((b) => b.status === 'APPROVED').length,
      REJECTED: bookings.filter((b) => b.status === 'REJECTED').length,
    }),
    [bookings]
  );

  const filteredBookings = useMemo(
    () =>
      statusFilter === 'ALL'
        ? bookings
        : bookings.filter((b) => b.status === statusFilter),
    [bookings, statusFilter]
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#101828] tracking-tight">
          Temporary Room Booking
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {isAdmin
            ? 'Review faculty requests for extra lectures or meetings, approve conflict-free slots, or submit an administrative booking request.'
            : 'Request an available classroom or hall for an extra lecture, remedial session, or meeting. Timetable and approved booking overlaps are blocked automatically.'}
        </p>
      </div>

      {/* Request Form */}
      <form
        onSubmit={handleSubmitBooking}
        noValidate
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <CalendarPlus className="w-4 h-4 text-[#2563EB]" />
            <h3 className="font-display text-base font-bold text-[#101828]">
              Request Temporary Classroom
            </h3>
          </div>
          <span className="text-xs text-slate-500 font-mono">
            {isCheckingRooms
              ? 'Checking conflicts...'
              : `${availableRooms.length} room${availableRooms.length === 1 ? '' : 's'} free`}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="booking-date"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Date (Mon–Fri)
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="booking-date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setSubmitFeedback(null);
                }}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="booking-start"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Start Time
            </label>
            <input
              id="booking-start"
              type="time"
              value={startTime}
              onChange={(e) => {
                setStartTime(e.target.value);
                setSubmitFeedback(null);
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] font-mono tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="booking-end"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              End Time
            </label>
            <input
              id="booking-end"
              type="time"
              value={endTime}
              onChange={(e) => {
                setEndTime(e.target.value);
                setSubmitFeedback(null);
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] font-mono tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="booking-room"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Available Room
            </label>
            <select
              id="booking-room"
              value={selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              disabled={isCheckingRooms || availableRooms.length === 0}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] disabled:bg-slate-50 disabled:text-slate-400"
            >
              {availableRooms.length === 0 ? (
                <option value="">No conflict-free rooms</option>
              ) : (
                availableRooms.map((res) => (
                  <option key={res.room.id} value={res.room.id}>
                    {res.room.code} — {res.room.name} ({res.room.floorLabel})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {slotNotice && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-[#D97706] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{slotNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-end">
          <div className="lg:col-span-3">
            <label
              htmlFor="booking-purpose"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Booking Purpose (Extra Lecture / Meeting / Review)
            </label>
            <input
              id="booking-purpose"
              type="text"
              maxLength={300}
              value={purpose}
              onChange={(e) => {
                setPurpose(e.target.value);
                setSubmitFeedback(null);
              }}
              placeholder="e.g., Extra remedial lecture on Graph Algorithms for AIML A"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            />
          </div>

          <div>
            <button
              type="submit"
              disabled={isSyncing || isCheckingRooms || availableRooms.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap"
            >
              {isSyncing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CalendarPlus className="w-4 h-4" />
              )}
              <span>{isSyncing ? 'Submitting...' : 'Submit Booking Request'}</span>
            </button>
          </div>
        </div>

        {submitFeedback && (
          <div
            role="status"
            className={`p-3.5 rounded-lg border text-xs flex items-center gap-2.5 ${
              submitFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-[#16A34A]'
                : 'bg-red-50 border-red-200 text-[#DC2626]'
            }`}
          >
            {submitFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{submitFeedback.message}</span>
          </div>
        )}
      </form>

      {/* Requests List / Admin Approval Queue */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#101828]">
              {isAdmin ? 'All Temporary Booking Requests' : 'Your Booking Requests'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdmin
                ? 'Approve or reject pending classroom requests. Approved bookings immediately block conflicting slots.'
                : 'Track approval status and admin notes for your submitted requests.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F7F8FC] border border-slate-200 rounded-lg">
            {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-[#101828] text-white'
                    : 'text-slate-600 hover:text-[#101828]'
                }`}
              >
                {status === 'ALL'
                  ? `All (${counts.ALL})`
                  : status === 'PENDING'
                    ? `Pending (${counts.PENDING})`
                    : status === 'APPROVED'
                      ? `Approved (${counts.APPROVED})`
                      : `Rejected (${counts.REJECTED})`}
              </button>
            ))}
          </div>
        </div>

        {reviewFeedback && (
          <div
            role="status"
            className={`mx-5 mt-4 p-3.5 rounded-lg border text-xs flex items-center gap-2.5 ${
              reviewFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-[#16A34A]'
                : 'bg-red-50 border-red-200 text-[#DC2626]'
            }`}
          >
            {reviewFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{reviewFeedback.message}</span>
          </div>
        )}

        {filteredBookings.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <div className="font-display text-sm font-bold text-[#101828]">
              No Booking Requests Found
            </div>
            <p className="text-xs text-slate-500">
              {statusFilter === 'ALL'
                ? 'Submit a temporary room booking request using the form above.'
                : `No ${statusFilter.toLowerCase()} booking requests at the moment.`}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredBookings.map((booking) => {
              const roomObj = db.rooms.find((r) => r.id === booking.roomId);
              return (
                <div
                  key={booking.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/50"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => openRoomModal(booking.roomId)}
                        className="font-mono text-sm font-bold text-[#2563EB] hover:underline"
                      >
                        {booking.roomCode}
                      </button>
                      <span className="text-xs font-medium text-slate-700">
                        {booking.roomName} · {booking.buildingCode} ({booking.floorLabel})
                        {roomObj ? ` · ${ROOM_TYPE_LABELS[roomObj.roomType] ?? roomObj.roomType}` : ''}
                      </span>
                      <StatusBadge status={booking.status} />
                    </div>

                    <div className="text-sm font-medium text-[#101828]">
                      {booking.purpose}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono tabular-nums font-semibold text-slate-700">
                        {booking.date} ({booking.day.slice(0, 3)}) · {formatTime12h(booking.startTime)} –{' '}
                        {formatTime12h(booking.endTime)}
                      </span>
                      <span>
                        Requested by <strong className="text-slate-700">{booking.requestedByName}</strong> (
                        {booking.requestedByDepartment})
                      </span>
                    </div>

                    {booking.status !== 'PENDING' && booking.reviewedByName && (
                      <div className="text-xs text-slate-500">
                        Reviewed by <span className="font-semibold">{booking.reviewedByName}</span>
                        {booking.reviewNote ? ` — "${booking.reviewNote}"` : ''}
                      </div>
                    )}
                  </div>

                  {isAdmin && booking.status === 'PENDING' && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                      <input
                        type="text"
                        maxLength={300}
                        value={reviewNotes[booking.id] ?? ''}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({
                            ...prev,
                            [booking.id]: e.target.value,
                          }))
                        }
                        placeholder="Optional review note"
                        className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                      />
                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={() => void handleReview(booking, 'APPROVED')}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={() => void handleReview(booking, 'REJECTED')}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
