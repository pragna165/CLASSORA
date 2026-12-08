import React from 'react';
import { Building2, Clock, DoorOpen } from 'lucide-react';
import { AvailabilitySearchPanel } from '../components/AvailabilitySearchPanel';
import { useClassora } from '../context/ClassoraContext';

export function FacultyDashboard() {
  const { db, currentUser, setCurrentPage } = useClassora();

  return (
    <div className="space-y-6">
      {/* Compact Context Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Signed in as {currentUser?.name ?? 'Faculty Member'} · {currentUser?.department}
          </div>
          <div className="mt-1 text-sm text-slate-700">
            Search verified availability across SVB and SMVB or browse floor plans.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 shrink-0">
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <DoorOpen className="w-4 h-4 text-[#2563EB]" />
            <span>{db.rooms.filter((r) => r.isActive).length} Active Rooms</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <Clock className="w-4 h-4 text-[#16A34A]" />
            <span>08:30–12:30 Mon–Fri</span>
          </span>
          <button
            type="button"
            onClick={() => setCurrentPage('building-explorer')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-[#101828] bg-slate-100 hover:bg-slate-200/70 rounded-lg transition-colors whitespace-nowrap"
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Building Explorer</span>
          </button>
        </div>
      </div>

      <AvailabilitySearchPanel
        heading="Find Your Available Classroom"
        subtitle="Select a weekday date, time slot, and campus block to inspect dynamically calculated room availability."
      />
    </div>
  );
}
