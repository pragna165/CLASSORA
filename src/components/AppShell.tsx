import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  DoorOpen,
  FileUp,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  PieChart,
  Search,
  Settings,
  Sparkles,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useClassora } from '../context/ClassoraContext';
import { PageId } from '../types';
import { BrandLogo } from './BrandLogo';

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

const PAGE_TITLES: Record<PageId, string> = {
  landing: 'Home',
  login: 'Sign In',
  'admin-dashboard': 'Admin Dashboard',
  'faculty-dashboard': 'Faculty Dashboard',
  'student-dashboard': 'Student Dashboard',
  'student-timetable': 'My Timetable',
  'student-find-room': 'Find a Classroom',
  'student-explorer': 'Room Explorer',
  'student-notifications': 'Notifications',
  'student-profile': 'My Profile',
  'student-help': 'Help & Support',
  'availability-search': 'Room Availability Search',
  'smart-room-finder': 'Smart Room Finder',
  'live-floor-map': 'Live Floor Map',
  'temporary-room-booking': 'Temporary Room Booking',
  'room-utilization-analytics': 'Room Utilization Analytics',
  'building-explorer': 'Building & Floor Explorer',
  'room-management': 'Room Management',
  'course-management': 'Course Management',
  'section-management': 'Section Management',
  'timetable-management': 'Timetable Management',
  'timetable-import': 'Timetable Import',
  'conflict-detection': 'Conflict Detection',
  'faculty-management': 'Faculty Management',
  'analytics-reports': 'Analytics & Reports',
  'activity-history': 'Activity History',
  'profile-settings': 'Profile & Settings',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    db,
    currentUser,
    currentPage,
    setCurrentPage,
    logout,
    conflicts,
    isFirebaseActive,
    unreadNotificationCount,
  } = useClassora();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const isAdmin = currentUser?.role === 'ADMIN';
  const isStudent = currentUser?.role === 'STUDENT';
  const pendingBookingsCount = (db.bookings ?? []).filter((b) => b.status === 'PENDING').length;

  const primaryNav: NavItem[] = isAdmin
    ? [
        { id: 'admin-dashboard', label: 'Admin Dashboard', icon: LayoutDashboard },
        { id: 'availability-search', label: 'Availability Search', icon: Search },
        { id: 'smart-room-finder', label: 'Smart Room Finder', icon: Sparkles },
        { id: 'live-floor-map', label: 'Live Floor Map', icon: Map },
        {
          id: 'temporary-room-booking',
          label: 'Temporary Room Booking',
          icon: CalendarPlus,
          badge: pendingBookingsCount > 0 ? pendingBookingsCount : undefined,
        },
        { id: 'room-utilization-analytics', label: 'Room Utilization Analytics', icon: PieChart },
        { id: 'building-explorer', label: 'Building Explorer', icon: Building2 },
        { id: 'timetable-management', label: 'Timetable Editor', icon: CalendarClock },
        { id: 'timetable-import', label: 'Timetable Import', icon: FileUp },
        {
          id: 'conflict-detection',
          label: 'Conflict Detection',
          icon: AlertTriangle,
          badge: conflicts.length > 0 ? conflicts.length : undefined,
        },
      ]
    : isStudent
      ? [
          { id: 'student-dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'student-timetable', label: 'My Timetable', icon: CalendarDays },
          { id: 'student-find-room', label: 'Find a Classroom', icon: Search },
          { id: 'smart-room-finder', label: 'Smart Room Finder', icon: Sparkles },
          { id: 'live-floor-map', label: 'Live Floor Map', icon: Map },
          { id: 'student-explorer', label: 'Room Explorer', icon: Building2 },
          {
            id: 'student-notifications',
            label: 'Notifications',
            icon: Bell,
            badge: unreadNotificationCount > 0 ? unreadNotificationCount : undefined,
          },
          { id: 'student-profile', label: 'My Profile', icon: UserCircle },
          { id: 'student-help', label: 'Help & Support', icon: HelpCircle },
        ]
      : [
          { id: 'faculty-dashboard', label: 'Faculty Dashboard', icon: LayoutDashboard },
          { id: 'availability-search', label: 'Room Search', icon: Search },
          { id: 'smart-room-finder', label: 'Smart Room Finder', icon: Sparkles },
          { id: 'live-floor-map', label: 'Live Floor Map', icon: Map },
          { id: 'temporary-room-booking', label: 'Temporary Room Booking', icon: CalendarPlus },
          { id: 'building-explorer', label: 'Building Explorer', icon: Building2 },
        ];

  const managementNav: NavItem[] = isAdmin
    ? [
        { id: 'room-management', label: 'Rooms (31)', icon: DoorOpen },
        { id: 'course-management', label: 'Courses (3)', icon: BookOpen },
        { id: 'section-management', label: 'Sections (7)', icon: GraduationCap },
        { id: 'faculty-management', label: 'Faculty Accounts', icon: Users },
        { id: 'analytics-reports', label: 'Analytics & Reports', icon: BarChart3 },
        { id: 'activity-history', label: 'Activity History', icon: Activity },
      ]
    : [];

  const handleNav = (id: PageId) => {
    setCurrentPage(id);
    setMobileNavOpen(false);
  };

  const renderNavSection = (title: string, items: NavItem[]) => (
    <div className="space-y-1">
      <div className="px-3 pb-1 text-[11px] font-semibold text-slate-400 tracking-wide">
        {title}
      </div>
      {items.map((item) => {
        const Icon = item.icon;
        const active = currentPage === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNav(item.id)}
            className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              active
                ? 'bg-[#2563EB]/10 text-[#2563EB]'
                : 'text-slate-600 hover:text-[#101828] hover:bg-slate-100/80'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#2563EB]' : 'text-slate-400'}`} />
              <span className="truncate">{item.label}</span>
            </span>
            {item.badge !== undefined && (
              <span className="font-mono tabular-nums text-xs font-semibold text-[#DC2626]">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-64">
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 shrink-0">
        <button type="button" onClick={() => handleNav('landing')} className="text-left">
          <BrandLogo size="sm" />
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-[#101828] rounded-md"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {renderNavSection(
          isAdmin ? 'Operations' : isStudent ? 'Student Portal' : 'Workspace',
          primaryNav
        )}
        {managementNav.length > 0 && renderNavSection('Campus & Reports', managementNav)}

        {isStudent ? (
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[11px] font-semibold text-slate-400 tracking-wide">
              Session
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                logout();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg text-slate-600 hover:text-[#DC2626] hover:bg-red-50 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0 text-slate-400" />
              <span>Logout</span>
            </button>
          </div>
        ) : (
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[11px] font-semibold text-slate-400 tracking-wide">
              Account
            </div>
            <button
              type="button"
              onClick={() => handleNav('profile-settings')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                currentPage === 'profile-settings'
                  ? 'bg-[#2563EB]/10 text-[#2563EB]'
                  : 'text-slate-600 hover:text-[#101828] hover:bg-slate-100/80'
              }`}
            >
              <Settings
                className={`w-4 h-4 shrink-0 ${
                  currentPage === 'profile-settings' ? 'text-[#2563EB]' : 'text-slate-400'
                }`}
              />
              <span>Profile & Settings</span>
            </button>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-slate-200 space-y-3 shrink-0">
        {!isFirebaseActive && (
          <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200/80 text-[11px] text-amber-800 leading-snug">
            <span className="font-semibold block">Local MVP Backend</span>
            <span>Persistent JSON server DB</span>
          </div>
        )}
        {currentUser ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#101828] truncate">
                {currentUser.name}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {currentUser.role === 'ADMIN'
                  ? `Administrator · ${currentUser.department}`
                  : currentUser.role === 'STUDENT'
                    ? `Student · ${currentUser.sectionName ?? currentUser.courseCode ?? currentUser.department}`
                    : `Faculty · ${currentUser.department}`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="p-2 text-slate-500 hover:text-[#DC2626] hover:bg-red-50 rounded-lg transition-colors shrink-0"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleNav('login')}
            className="w-full py-2 px-3 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors"
          >
            Sign In to Account
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F8FC]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#101828]/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-[#101828] rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">CLASSORA</span>
              <ChevronRight className="w-4 h-4 text-slate-300 hidden sm:inline shrink-0" />
              <h1 className="font-display font-bold text-[#101828] truncate">
                {PAGE_TITLES[currentPage]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={() => handleNav(isStudent ? 'student-find-room' : 'availability-search')}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Find Classroom</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('login')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#101828] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
