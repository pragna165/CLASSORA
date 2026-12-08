import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { AvailabilitySearchPanel } from '../components/AvailabilitySearchPanel';
import { BrandLogo } from '../components/BrandLogo';
import { useClassora } from '../context/ClassoraContext';

export function AvailabilitySearchPage() {
  const { currentUser, setCurrentPage } = useClassora();

  if (currentUser) {
    return (
      <AvailabilitySearchPanel
        heading="Room Availability Search"
        subtitle="Filter by date, time window, building, floor, and room type—or enter a natural language request."
      />
    );
  }

  // Public access path from Landing Page CTA "Find Available Rooms"
  return (
    <div className="min-h-screen bg-[#F7F8FC]">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setCurrentPage('landing')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#101828]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Home</span>
          </button>
          <span className="text-slate-300">|</span>
          <BrandLogo size="sm" />
        </div>
        <button
          type="button"
          onClick={() => setCurrentPage('login')}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#101828] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
        >
          Faculty / Admin Login
        </button>
      </header>
      <main className="max-w-[1280px] mx-auto px-4 sm:px-8 py-8">
        <AvailabilitySearchPanel
          heading="Find Your Available Classroom"
          subtitle="Live campus room availability calculated from verified academic timetables."
        />
      </main>
    </div>
  );
}
