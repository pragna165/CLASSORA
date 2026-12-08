/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppShell } from './components/AppShell';
import { RoomDetailModal } from './components/RoomDetailModal';
import { ClassoraProvider, useClassora } from './context/ClassoraContext';
import { ActivityHistoryPage } from './pages/ActivityHistoryPage';
import { AdminDashboard } from './pages/AdminDashboard';
import { AnalyticsReportsPage } from './pages/AnalyticsReportsPage';
import { AvailabilitySearchPage } from './pages/AvailabilitySearchPage';
import { BuildingExplorerPage } from './pages/BuildingExplorerPage';
import { ConflictDetectionPage } from './pages/ConflictDetectionPage';
import { CourseManagementPage } from './pages/CourseManagementPage';
import { FacultyDashboard } from './pages/FacultyDashboard';
import { FacultyManagementPage } from './pages/FacultyManagementPage';
import { LandingPage } from './pages/LandingPage';
import { LiveFloorMapPage } from './pages/LiveFloorMapPage';
import { LoginPage } from './pages/LoginPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { RoomManagementPage } from './pages/RoomManagementPage';
import { RoomUtilizationAnalyticsPage } from './pages/RoomUtilizationAnalyticsPage';
import { SectionManagementPage } from './pages/SectionManagementPage';
import { SmartRoomFinderPage } from './pages/SmartRoomFinderPage';
import { TemporaryRoomBookingPage } from './pages/TemporaryRoomBookingPage';
import { TimetableImportPage } from './pages/TimetableImportPage';
import { TimetableManagementPage } from './pages/TimetableManagementPage';
import { StudentDashboard } from './pages/student/StudentDashboard';
import { StudentFindClassroomPage } from './pages/student/StudentFindClassroomPage';
import { StudentHelpPage } from './pages/student/StudentHelpPage';
import { StudentNotificationsPage } from './pages/student/StudentNotificationsPage';
import { StudentProfilePage } from './pages/student/StudentProfilePage';
import { StudentRoomExplorerPage } from './pages/student/StudentRoomExplorerPage';
import { StudentTimetablePage } from './pages/student/StudentTimetablePage';

function ClassoraRouter() {
  const { currentPage, currentUser, isLoading, apiError, db, retryLoad } = useClassora();

  if (isLoading && db.rooms.length === 0) {
    return (
      <div className="min-h-screen bg-[#F7F8FC] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-8 py-7 text-center max-w-sm w-full space-y-3">
          <div className="w-8 h-8 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="font-display text-base font-bold text-[#101828]">
            Connecting to CLASSORA Backend
          </div>
          <p className="text-xs text-slate-500">
            Loading buildings, 31 campus rooms, and verified timetable schedules...
          </p>
        </div>
      </div>
    );
  }

  if (apiError && db.rooms.length === 0) {
    return (
      <div className="min-h-screen bg-[#F7F8FC] flex items-center justify-center p-6">
        <div className="bg-white border border-red-200 rounded-xl p-7 max-w-md w-full space-y-4">
          <div className="font-display text-lg font-bold text-[#101828]">
            Backend Service Unavailable
          </div>
          <p className="text-xs text-[#DC2626] bg-red-50 border border-red-200 rounded-lg p-3">
            {apiError}
          </p>
          <p className="text-xs text-slate-600">
            Verify that the local CLASSORA Express server is running and try again. CLASSORA never fabricates offline availability data.
          </p>
          <button
            type="button"
            onClick={() => void retryLoad()}
            className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (currentPage === 'landing') {
    return (
      <>
        <LandingPage />
        <RoomDetailModal />
      </>
    );
  }

  if (currentPage === 'login') {
    return <LoginPage />;
  }

  if (currentPage === 'availability-search' && !currentUser) {
    return (
      <>
        <AvailabilitySearchPage />
        <RoomDetailModal />
      </>
    );
  }

  const renderWorkspacePage = () => {
    switch (currentPage) {
      case 'admin-dashboard':
        return <AdminDashboard />;
      case 'faculty-dashboard':
        return <FacultyDashboard />;
      case 'student-dashboard':
        return <StudentDashboard />;
      case 'student-timetable':
        return <StudentTimetablePage />;
      case 'student-find-room':
        return <StudentFindClassroomPage />;
      case 'student-explorer':
        return <StudentRoomExplorerPage />;
      case 'student-notifications':
        return <StudentNotificationsPage />;
      case 'student-profile':
        return <StudentProfilePage />;
      case 'student-help':
        return <StudentHelpPage />;
      case 'availability-search':
        return <AvailabilitySearchPage />;
      case 'smart-room-finder':
        return <SmartRoomFinderPage />;
      case 'live-floor-map':
        return <LiveFloorMapPage />;
      case 'temporary-room-booking':
        return <TemporaryRoomBookingPage />;
      case 'room-utilization-analytics':
        return <RoomUtilizationAnalyticsPage />;
      case 'building-explorer':
        return <BuildingExplorerPage />;
      case 'room-management':
        return <RoomManagementPage />;
      case 'course-management':
        return <CourseManagementPage />;
      case 'section-management':
        return <SectionManagementPage />;
      case 'timetable-management':
        return <TimetableManagementPage />;
      case 'timetable-import':
        return <TimetableImportPage />;
      case 'conflict-detection':
        return <ConflictDetectionPage />;
      case 'faculty-management':
        return <FacultyManagementPage />;
      case 'analytics-reports':
        return <AnalyticsReportsPage />;
      case 'activity-history':
        return <ActivityHistoryPage />;
      case 'profile-settings':
        return <ProfileSettingsPage />;
      default:
        return currentUser?.role === 'ADMIN' ? (
          <AdminDashboard />
        ) : currentUser?.role === 'STUDENT' ? (
          <StudentDashboard />
        ) : (
          <FacultyDashboard />
        );
    }
  };

  return (
    <AppShell>
      {renderWorkspacePage()}
      <RoomDetailModal />
    </AppShell>
  );
}

export default function App() {
  return (
    <ClassoraProvider>
      <ClassoraRouter />
    </ClassoraProvider>
  );
}
