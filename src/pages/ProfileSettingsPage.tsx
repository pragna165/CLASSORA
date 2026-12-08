import React, { useEffect, useState } from 'react';
import { CheckCircle2, Info, RotateCcw, ShieldCheck, UserCheck } from 'lucide-react';
import { useClassora } from '../context/ClassoraContext';

export function ProfileSettingsPage() {
  const { currentUser, isFirebaseActive, updateCurrentUserProfile, resetDemoData, logout } =
    useClassora();

  const [name, setName] = useState(currentUser?.name ?? '');
  const [department, setDepartment] = useState(currentUser?.department ?? '');
  const [designation, setDesignation] = useState(currentUser?.designation ?? '');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetDone, setResetDone] = useState(false);

  useEffect(() => {
    setName(currentUser?.name ?? '');
    setDepartment(currentUser?.department ?? '');
    setDesignation(currentUser?.designation ?? '');
  }, [currentUser?.id, currentUser?.name, currentUser?.department, currentUser?.designation]);

  if (!currentUser) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    setErrorMsg(null);
    const res = await updateCurrentUserProfile(name, department, designation);
    if (res.ok) {
      setSavedMsg('Profile settings saved.');
    } else {
      setErrorMsg(res.error ?? 'Could not save profile settings.');
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
          Profile & System Settings
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Manage your account information and view storage configuration.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            {currentUser.role === 'ADMIN' ? (
              <ShieldCheck className="w-5 h-5 text-[#7C3AED]" />
            ) : (
              <UserCheck className="w-5 h-5 text-[#2563EB]" />
            )}
            <div>
              <div className="font-display font-bold text-[#101828]">{currentUser.email}</div>
              <div className="text-xs text-slate-500">
                Role: {currentUser.role === 'ADMIN' ? 'Administrator (Full Control)' : 'Faculty (Read & Search)'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="px-3.5 py-1.5 text-xs font-semibold text-[#DC2626] bg-red-50 hover:bg-red-100 rounded-lg"
          >
            Sign Out
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Designation</label>
          <input
            type="text"
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>

        {errorMsg && (
          <div className="text-xs font-medium text-[#DC2626]">{errorMsg}</div>
        )}
        {savedMsg && (
          <div className="text-xs font-medium text-[#16A34A] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            <span>{savedMsg}</span>
          </div>
        )}

        <button
          type="submit"
          className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
        >
          Save Profile
        </button>
      </form>

      {/* Storage & Demo Mode Notice */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-sm font-bold text-[#101828]">
              {isFirebaseActive ? 'Cloud Mode Connected' : 'Local MVP Backend (Persistent Server JSON DB)'}
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              {isFirebaseActive
                ? 'Connected to configured cloud project for authentication and storage.'
                : 'CLASSORA is connected to the local Node.js + Express REST API backed by atomic persistent JSON storage. Local MVP authentication is intended for development and staging before connecting Supabase Auth.'}
            </p>
          </div>
        </div>

        {currentUser.role === 'ADMIN' && (
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Restore the initial 31 rooms, 2 buildings, 7 floors, 3 courses, 7 sections, and starter timetables.
            </div>
            <button
              type="button"
              onClick={async () => {
                setErrorMsg(null);
                const res = await resetDemoData();
                if (res.ok) {
                  setResetDone(true);
                } else {
                  setErrorMsg(res.error ?? 'Reset failed.');
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#DC2626] bg-red-50 hover:bg-red-100 rounded-lg whitespace-nowrap self-start"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo Data</span>
            </button>
          </div>
        )}

        {resetDone && (
          <div className="text-xs font-medium text-[#16A34A]">
            Demo dataset restored to clean initial state.
          </div>
        )}
      </div>
    </div>
  );
}
