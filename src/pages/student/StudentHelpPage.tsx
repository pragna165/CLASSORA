import React, { useState } from 'react';
import { Building2, ChevronDown, Clock, HelpCircle, Search } from 'lucide-react';
import { StatusIndicator } from '../../components/StatusIndicator';
import { useClassora } from '../../context/ClassoraContext';
import { COLLEGE_PERIODS } from '../../data/seedData';

const FAQS = [
  {
    q: 'Why does a room show "Timetable Not Configured" (Amber) instead of "Available"?',
    a: 'CLASSORA never assumes a room is free when timetable data is missing. Only rooms with verified active schedules and zero overlapping sessions in your selected time window appear Green (Available).',
  },
  {
    q: 'How do I find out which building and floor my next class is in?',
    a: 'Open My Timetable or your Dashboard and click the room code (for example, SMVB G2 or SVB 001). A detail panel will show the exact block, floor, room type, and full daily schedule.',
  },
  {
    q: 'Why is my section classroom free while my class is in a lab?',
    a: 'When your section moves to a laboratory (for example, DBMS Lab in SMVB G2), your regular lecture room is not occupied by your section during that time—so other students or faculty may find it available.',
  },
  {
    q: 'Can I change my enrolled section or course category in My Profile?',
    a: 'No. Course, year, section, and student ID assignments are controlled by Academic Administration. Contact your department Timetable Coordinator if your section assignment needs correction.',
  },
];

export function StudentHelpPage() {
  const { setCurrentPage } = useClassora();
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
          Help & Student Support
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Guide to reading CLASSORA room availability statuses, campus bell timings, and building layouts.
        </p>
      </div>

      {/* Room Status Legend */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="font-display text-base font-bold text-[#101828]">
          Understanding Classroom Availability Statuses
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-lg bg-[#F7F8FC] border border-slate-200">
            <StatusIndicator status="AVAILABLE" />
            <p className="mt-2 text-xs text-slate-600">
              Verified free for the entire requested time range in the configured timetable.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-[#F7F8FC] border border-slate-200">
            <StatusIndicator status="OCCUPIED" />
            <p className="mt-2 text-xs text-slate-600">
              Booked for a lecture, lab, or seminar overlapping your selected time window.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-[#F7F8FC] border border-slate-200">
            <StatusIndicator status="NOT_CONFIGURED" />
            <p className="mt-2 text-xs text-slate-600">
              Timetable information is not yet configured for this room. Check with administration before using.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-[#F7F8FC] border border-slate-200">
            <StatusIndicator status="INACTIVE" />
            <p className="mt-2 text-xs text-slate-600">
              Temporarily closed or deactivated by administration and unavailable for booking.
            </p>
          </div>
        </div>
      </section>

      {/* College Schedule & Quick Tools */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 font-display text-base font-bold text-[#101828]">
            <Clock className="w-4 h-4 text-[#2563EB]" />
            <span>College Bell Schedule (Mon–Fri)</span>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {COLLEGE_PERIODS.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between">
                <span className={p.isBreak ? 'text-slate-500 font-medium' : 'font-semibold text-[#101828]'}>
                  {p.id === 'BREAK' ? 'Morning Break' : `Period ${p.id.replace('P', '')}`}
                </span>
                <span className="font-mono tabular-nums text-slate-600">
                  {p.startTime} – {p.endTime}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 font-display text-base font-bold text-[#101828]">
              <Building2 className="w-4 h-4 text-[#2563EB]" />
              <span>Campus Blocks Quick Reference</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>SVB Block:</strong> 4 floors (Ground, First, Second, Third) housing DS Lab, Chemistry Lab, Biology Lab, Physics Lab, CS Lab, Seminar Hall, Library, and Classrooms.
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>SMVB Block:</strong> 3 floors (Ground, First, Second) housing DBMS Lab, OOPP Lab, WD/PB Lab, Engineering Room, Seminar Hall, Library, and Classrooms.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCurrentPage('student-find-room')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Find a Classroom</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage('student-explorer')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#101828] bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Open Room Explorer</span>
            </button>
          </div>
        </section>
      </div>

      {/* FAQ Accordion */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-[#2563EB]" />
          <h3 className="font-display text-base font-bold text-[#101828]">
            Frequently Asked Questions
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {FAQS.map((item, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 transition-colors"
                >
                  <span className="text-sm font-semibold text-[#101828]">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-4 text-xs text-slate-600 leading-relaxed">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
