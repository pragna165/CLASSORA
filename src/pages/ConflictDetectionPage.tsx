import React from 'react';
import { AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
import { useClassora } from '../context/ClassoraContext';
import { formatTime12h } from '../services/availabilityEngine';

export function ConflictDetectionPage() {
  const { conflicts, deleteTimetableEvent, setCurrentPage } = useClassora();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
            Timetable Conflict Detection
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Automatically audits all scheduled sessions for room double-bookings, overlapping section classes, inactive room usage, and invalid time ranges.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCurrentPage('timetable-management')}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap self-start"
        >
          Open Timetable Editor
        </button>
      </div>

      {conflicts.length === 0 ? (
        <div className="bg-white border border-emerald-200 rounded-xl p-10 text-center">
          <CheckCircle2 className="w-10 h-10 text-[#16A34A] mx-auto mb-3" />
          <h3 className="font-display text-lg font-bold text-[#101828]">
            Zero Timetable Conflicts Detected
          </h3>
          <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
            Every active room assignment and section schedule passes double-booking, overlap, and time-range validation.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {conflicts.map((conflict) => (
            <div
              key={conflict.id}
              className="bg-white border border-red-200 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-mono font-semibold text-[#DC2626]">
                      {conflict.type.replace(/_/g, ' ')} · {conflict.day} · {formatTime12h(conflict.startTime)} – {formatTime12h(conflict.endTime)}
                    </div>
                    <div className="text-sm font-semibold text-[#101828] mt-1">
                      {conflict.message}
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                {conflict.events.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#F7F8FC] border border-slate-200 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#101828]">
                        {evt.sectionName} · {evt.subjectName}
                      </div>
                      <div className="font-mono text-slate-500 mt-0.5">
                        {formatTime12h(evt.startTime)} – {formatTime12h(evt.endTime)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteTimetableEvent(evt.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#DC2626] hover:bg-red-50 rounded-md"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
