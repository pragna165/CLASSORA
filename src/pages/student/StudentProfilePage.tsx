import React, { useEffect, useState } from 'react';
import { CheckCircle2, GraduationCap, Lock, UserCircle } from 'lucide-react';
import { useClassora } from '../../context/ClassoraContext';

export function StudentProfilePage() {
  const { currentUser, updateStudentPersonalProfile, logout } = useClassora();

  const [name, setName] = useState(currentUser?.name ?? '');
  const [phone, setPhone] = useState(currentUser?.phone ?? '');
  const [bio, setBio] = useState(currentUser?.bio ?? '');
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setName(currentUser?.name ?? '');
    setPhone(currentUser?.phone ?? '');
    setBio(currentUser?.bio ?? '');
  }, [currentUser?.id, currentUser?.name, currentUser?.phone, currentUser?.bio]);

  if (!currentUser) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    if (name.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    const res = await updateStudentPersonalProfile(name, phone, bio);
    if (!res.ok) {
      setError(res.error ?? 'Could not save profile.');
      return;
    }
    setSavedMsg('Personal profile preferences saved.');
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
          My Student Profile
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          View your enrolled course and section details, and update your personal contact preferences.
        </p>
      </div>

      {/* Academic Identity Card (Read-Only) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#16A34A]">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <div className="font-display text-lg font-bold text-[#101828]">
                {currentUser.name}
              </div>
              <div className="text-xs text-slate-500 font-mono">{currentUser.email}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="px-3.5 py-2 text-xs font-semibold text-[#DC2626] bg-red-50 hover:bg-red-100 rounded-lg self-start sm:self-auto"
          >
            Logout
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-slate-500 flex items-center gap-1">
              <Lock className="w-3 h-3" />
              <span>Course Category</span>
            </div>
            <div className="mt-1 font-display font-bold text-sm text-[#101828]">
              {currentUser.courseCode ?? 'Not Configured'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 flex items-center gap-1">
              <Lock className="w-3 h-3" />
              <span>Academic Year</span>
            </div>
            <div className="mt-1 font-display font-bold text-sm text-[#101828]">
              {currentUser.year ?? 'Not Configured'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 flex items-center gap-1">
              <Lock className="w-3 h-3" />
              <span>Assigned Section</span>
            </div>
            <div className="mt-1 font-display font-bold text-sm text-[#2563EB]">
              {currentUser.sectionName ?? 'Not Configured'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 flex items-center gap-1">
              <Lock className="w-3 h-3" />
              <span>Student ID</span>
            </div>
            <div className="mt-1 font-mono font-bold text-sm text-[#101828]">
              {currentUser.studentId ?? 'Not Configured'}
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-500 bg-[#F7F8FC] border border-slate-200/80 rounded-lg px-3.5 py-2.5">
          Course, year, section, and student ID records are managed by Academic Administration and cannot be edited by students.
        </div>
      </section>

      {/* Editable Personal Details */}
      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <UserCircle className="w-4 h-4 text-[#2563EB]" />
          <h3 className="font-display text-base font-bold text-[#101828]">
            Personal Preferences
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="stu-prof-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Display Name
            </label>
            <input
              id="stu-prof-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label htmlFor="stu-prof-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Contact Phone (Optional)
            </label>
            <input
              id="stu-prof-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="stu-prof-bio" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Personal Study Note (Optional)
          </label>
          <textarea
            id="stu-prof-bio"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="e.g., Prefer quiet rooms on SVB second floor between P2 and P3."
            className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
          />
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-[#DC2626]">
            {error}
          </div>
        )}
        {savedMsg && (
          <div className="text-xs font-medium text-[#16A34A] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            <span>{savedMsg}</span>
          </div>
        )}

        <button
          type="submit"
          className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors"
        >
          Save Personal Details
        </button>
      </form>
    </div>
  );
}
