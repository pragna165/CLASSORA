import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  GraduationCap,
  Layers,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { StatusIndicator } from '../components/StatusIndicator';
import { useClassora } from '../context/ClassoraContext';
import { searchRoomsAvailability } from '../services/availabilityEngine';

const HERO_IMG_PATH = '/src/assets/images/hero_campus_hall_1796464301658.jpg';

export function LandingPage() {
  const { db, setCurrentPage, currentUser } = useClassora();
  const [imgFailed, setImgFailed] = useState(false);

  const previewResults = useMemo(() => {
    return searchRoomsAvailability(db.rooms, db.timetableEvents, {
      day: 'MONDAY',
      startTime: '10:40',
      endTime: '11:35',
      buildingCode: 'ALL',
      floorNumber: 'ALL',
      roomType: 'ALL',
    }).slice(0, 6);
  }, [db.rooms, db.timetableEvents]);

  const totalFloors = db.buildings.reduce((sum, b) => sum + b.floorsCount, 0);

  return (
    <div className="min-h-screen bg-[#F7F8FC] text-[#101828]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="text-left shrink-0"
          >
            <BrandLogo size="md" />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#how-it-works" className="hover:text-[#101828] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#availability-engine" className="hover:text-[#101828] transition-colors whitespace-nowrap shrink-0">
              Availability Engine
            </a>
            <a href="#campus-structure" className="hover:text-[#101828] transition-colors whitespace-nowrap shrink-0">
              Campus Structure
            </a>
            <a href="#dashboard-preview" className="hover:text-[#101828] transition-colors whitespace-nowrap shrink-0">
              Live Preview
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() =>
                setCurrentPage(
                  currentUser
                    ? currentUser.role === 'ADMIN'
                      ? 'admin-dashboard'
                      : currentUser.role === 'STUDENT'
                        ? 'student-dashboard'
                        : 'faculty-dashboard'
                    : 'login'
                )
              }
              className="px-4 py-2 text-xs font-semibold text-white bg-[#101828] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {currentUser ? 'Open Workspace' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-10 sm:pt-14 pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center py-2">
            <p className="text-xs font-semibold text-[#2563EB] tracking-wide mb-3">
              Find Space. Focus on Learning.
            </p>
            <h1
              className="font-display font-extrabold text-[#101828] tracking-tight leading-[1.08]"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
            >
              Find the Right Classroom. At the Right Time.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              Discover available classrooms instantly with intelligent timetable-based availability and centralized campus space management.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setCurrentPage(currentUser?.role === 'STUDENT' ? 'student-find-room' : 'availability-search')
                }
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Search className="w-4 h-4" />
                <span>Find Available Rooms</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage('login')}
                className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-[#16A34A] bg-emerald-50/70 border border-emerald-200 hover:bg-emerald-100/70 rounded-lg transition-colors whitespace-nowrap"
              >
                <GraduationCap className="w-4 h-4" />
                <span>Student Login</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage('login')}
                className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-[#101828] bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>Faculty Login</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage('login')}
                className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-[#7C3AED] bg-violet-50/70 border border-violet-200 hover:bg-violet-100/70 rounded-lg transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Admin Login</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] sm:min-h-[360px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              {!imgFailed ? (
                <img
                  src={HERO_IMG_PATH}
                  alt="Modern university academic lecture hall and sunlit campus atrium"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full lg:h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-slate-100 to-blue-50 text-center">
                  <Building2 className="w-12 h-12 text-[#2563EB] mb-3" />
                  <p className="font-display font-bold text-[#101828]">SVB & SMVB Campus Blocks</p>
                  <p className="text-sm text-slate-500 mt-1">31 Academic Rooms Across 7 Floors</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column KPI Strip below hero split */}
        <div className="mt-10 bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="px-6 py-5">
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#101828]">
              {db.rooms.length}
            </div>
            <div className="mt-1 text-xs font-medium text-slate-500">
              Total Academic Rooms
            </div>
          </div>
          <div className="px-6 py-5">
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#101828]">
              {db.buildings.length}
            </div>
            <div className="mt-1 text-xs font-medium text-slate-500">
              Campus Buildings (SVB & SMVB)
            </div>
          </div>
          <div className="px-6 py-5">
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#101828]">
              {totalFloors}
            </div>
            <div className="mt-1 text-xs font-medium text-slate-500">
              Total Floors Mapped
            </div>
          </div>
          <div className="px-6 py-5">
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#101828]">
              {db.courses.length}
            </div>
            <div className="mt-1 text-xs font-medium text-slate-500">
              Course Categories (AIML, AIDS, PUC)
            </div>
          </div>
        </div>
      </section>

      {/* 01. How It Works */}
      <section id="how-it-works" className="max-w-[1280px] mx-auto px-4 sm:px-8 py-14 border-t border-slate-200/80">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#101828] tracking-tight">
            01. How CLASSORA Works
          </h2>
          <p className="mt-2 text-slate-600">
            Replacing manual spreadsheet and Word timetable cross-checks with deterministic room-level scheduling.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="text-xs font-mono font-semibold text-[#2563EB]">Step 01</div>
            <h3 className="mt-2 font-display text-lg font-bold text-[#101828]">
              Centralize Campus Space
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Every classroom, laboratory, seminar hall, and utility space across SVB (16 rooms) and SMVB (15 rooms) lives in one verified directory.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="text-xs font-mono font-semibold text-[#2563EB]">Step 02</div>
            <h3 className="mt-2 font-display text-lg font-bold text-[#101828]">
              Import & Validate Timetables
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Upload department Word (.docx) or CSV schedules, review parsed assignments, and automatically block double-bookings or inactive rooms.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="text-xs font-mono font-semibold text-[#2563EB]">Step 03</div>
            <h3 className="mt-2 font-display text-lg font-bold text-[#101828]">
              Query Real-Time Free Rooms
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Faculty pick any weekday and time window—or type a natural language request—to see strictly verified Green, Red, Amber, and Grey room statuses.
            </p>
          </div>
        </div>
      </section>

      {/* 02. Intelligent Availability Engine */}
      <section id="availability-engine" className="bg-white border-y border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#101828] tracking-tight">
              02. Intelligent Availability Engine
            </h2>
            <p className="mt-3 text-slate-600 leading-relaxed">
              Availability is always calculated live from actual assigned room events—never inferred from a section&apos;s home classroom.
            </p>
            <div className="mt-6 space-y-3 text-sm text-slate-700">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-[#16A34A] mt-0.5 shrink-0" />
                <span>
                  Evaluates exact time overlap: <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">existingStart &lt; requestedEnd && existingEnd &gt; requestedStart</code>
                </span>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
                <span>
                  Tracks lab independence: when AIML A has DBMS Lab in SMVB G2, SMVB 008 remains available unless another class is assigned there.
                </span>
              </div>
              <div className="flex items-start gap-3">
                <CalendarCheck className="w-4 h-4 text-[#D97706] mt-0.5 shrink-0" />
                <span>
                  Honest unknown-state handling: rooms without configured timetable records appear as Amber rather than falsely green.
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-xl p-5 bg-[#F7F8FC]">
              <StatusIndicator status="AVAILABLE" />
              <p className="mt-2.5 text-sm text-slate-600">
                Active room with configured timetable and zero overlapping classes in the requested window.
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-5 bg-[#F7F8FC]">
              <StatusIndicator status="OCCUPIED" />
              <p className="mt-2.5 text-sm text-slate-600">
                Assigned to a lecture, laboratory, or seminar overlapping the selected date and time range.
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-5 bg-[#F7F8FC]">
              <StatusIndicator status="NOT_CONFIGURED" />
              <p className="mt-2.5 text-sm text-slate-600">
                Timetable records are missing for this space. Missing schedules are never treated as proof of availability.
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-5 bg-[#F7F8FC]">
              <StatusIndicator status="INACTIVE" />
              <p className="mt-2.5 text-sm text-slate-600">
                Deactivated for maintenance or administrative hold and blocked from timetable assignment.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 03. Campus Structure */}
      <section id="campus-structure" className="max-w-[1280px] mx-auto px-4 sm:px-8 py-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#101828] tracking-tight">
              03. Campus Structure & Programs
            </h2>
            <p className="mt-2 text-slate-600">
              Two academic blocks, seven floors, 31 verified spaces, and three course categories.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCurrentPage('login')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
          >
            <span>Explore floor plans after sign in</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {db.buildings.map((bld) => {
            const bldRooms = db.rooms.filter((r) => r.buildingId === bld.id);
            return (
              <div key={bld.id} className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
                  <div>
                    <div className="text-xs font-mono text-slate-500">Academic Block</div>
                    <h3 className="font-display text-xl font-bold text-[#101828] mt-0.5">
                      {bld.code} Block
                    </h3>
                  </div>
                  <div className="text-right font-mono tabular-nums text-xs text-slate-600">
                    <div>{bld.floorsCount} Floors</div>
                    <div>{bldRooms.length} Rooms</div>
                  </div>
                </div>
                <p className="mt-4 text-sm text-slate-600">{bld.description}</p>
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {bld.floorLabels.map((label, idx) => {
                    const count = bldRooms.filter((r) => r.floorNumber === idx).length;
                    return (
                      <div
                        key={label}
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#F7F8FC] border border-slate-200/80 text-xs"
                      >
                        <span className="font-medium text-[#101828] flex items-center gap-2">
                          <Layers className="w-3.5 h-3.5 text-slate-400" />
                          <span>{label}</span>
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-600">
                          {count} rooms
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 bg-white border border-slate-200 rounded-xl p-6">
          <div className="text-xs font-semibold text-slate-500 mb-3">
            Course Categories & Registered Sections
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {db.courses.map((course) => {
              const secs = db.sections.filter((s) => s.courseId === course.id);
              return (
                <div key={course.id} className="space-y-1.5">
                  <div className="font-display font-bold text-[#101828]">
                    {course.code} — {course.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    Sections: {secs.map((s) => s.name).join(' · ')}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 04. Live Dashboard Preview */}
      <section id="dashboard-preview" className="max-w-[1280px] mx-auto px-4 sm:px-8 pb-16">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#101828]">
                04. Live Availability Preview — Monday Period 3 (10:40–11:35 AM)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Computed live from stored campus rooms and timetable events.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setCurrentPage(currentUser?.role === 'STUDENT' ? 'student-find-room' : 'availability-search')
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Run Custom Search</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-6">Room</th>
                  <th className="py-3 px-4">Block & Floor</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-6">Computed Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {previewResults.map((res) => (
                  <tr key={res.room.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-6 font-semibold text-[#101828]">
                      <span className="font-mono">{res.room.code}</span>
                      <span className="text-slate-500 font-normal ml-2">{res.room.name}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 text-xs">
                      {res.room.buildingCode} · {res.room.floorLabel}
                    </td>
                    <td className="py-3 px-4 text-slate-600 text-xs">
                      {res.room.roomType.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-6">
                      <StatusIndicator status={res.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <span aria-hidden="true">·</span>
            <span>Find Space. Focus on Learning.</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() =>
                setCurrentPage(currentUser?.role === 'STUDENT' ? 'student-find-room' : 'availability-search')
              }
              className="hover:text-[#101828]"
            >
              Availability Search
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage('login')}
              className="hover:text-[#101828]"
            >
              Portal Login
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
