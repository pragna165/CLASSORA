import React, { useState } from 'react';
import { Edit2, GraduationCap, Plus, Trash2, X } from 'lucide-react';
import { useClassora } from '../context/ClassoraContext';
import { Section } from '../types';

export function SectionManagementPage() {
  const { db, addSection, updateSection, deleteSection } = useClassora();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Section | null>(null);
  const [name, setName] = useState('');
  const [courseId, setCourseId] = useState(db.courses[0]?.id ?? 'crs-aiml');
  const [year, setYear] = useState('2nd Year');
  const [defaultRoomId, setDefaultRoomId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const openNew = () => {
    setEditing(null);
    setName('');
    setCourseId(db.courses[0]?.id ?? 'crs-aiml');
    setYear('1st Year');
    setDefaultRoomId('');
    setError(null);
    setShowForm(true);
  };

  const openEdit = (sec: Section) => {
    setEditing(sec);
    setName(sec.name);
    setCourseId(sec.courseId);
    setYear(sec.year);
    setDefaultRoomId(sec.defaultRoomId ?? '');
    setError(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const course = db.courses.find((c) => c.id === courseId);
    if (!course) return;

    if (editing) {
      const res = await updateSection({
        ...editing,
        name: name.trim(),
        courseId: course.id,
        courseCode: course.code,
        year,
        defaultRoomId: defaultRoomId || undefined,
      });
      if (!res.ok) {
        setError(res.error ?? 'Unable to update section.');
        return;
      }
    } else {
      const res = await addSection({
        name: name.trim(),
        courseId: course.id,
        courseCode: course.code,
        year,
        defaultRoomId: defaultRoomId || undefined,
      });
      if (!res.ok) {
        setError(res.error ?? 'Unable to add section.');
        return;
      }
    }
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
            Section Management
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Manage academic sections (AIML A/B/C, AIDS A/B, PUC PCMC/PCMB) and home classroom metadata.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg self-start"
        >
          <Plus className="w-4 h-4" />
          <span>Add Section</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-display text-base font-bold text-[#101828]">
              {editing ? `Edit ${editing.name}` : 'Create Section'}
            </h3>
            <button type="button" onClick={() => setShowForm(false)} className="text-slate-400">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Section Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. AIML D"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Course</label>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              >
                {db.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Academic Year</label>
              <select
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              >
                <option value="1st Year">1st Year</option>
                <option value="2nd Year">2nd Year</option>
                <option value="3rd Year">3rd Year</option>
                <option value="4th Year">4th Year</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Home Classroom (reference)
              </label>
              <select
                value={defaultRoomId}
                onChange={(e) => setDefaultRoomId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              >
                <option value="">Not assigned</option>
                {db.rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} ({r.name})
                  </option>
                ))}
              </select>
            </div>
          </div>
          {error && <div className="text-xs text-[#DC2626]">{error}</div>}
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] rounded-lg"
          >
            Save Section
          </button>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 font-semibold text-slate-500">
                <th className="py-3 px-4">Section</th>
                <th className="py-3 px-4">Course</th>
                <th className="py-3 px-4">Year</th>
                <th className="py-3 px-4">Reference Home Room</th>
                <th className="py-3 px-4">Scheduled Sessions</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {db.sections.map((sec) => {
                const homeRoom = db.rooms.find((r) => r.id === sec.defaultRoomId);
                const count = db.timetableEvents.filter((e) => e.sectionId === sec.id).length;
                return (
                  <tr key={sec.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-bold text-[#101828]">
                      <span className="inline-flex items-center gap-2">
                        <GraduationCap className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>{sec.name}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">{sec.courseCode}</td>
                    <td className="py-3 px-4 text-slate-600">{sec.year}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {homeRoom ? `${homeRoom.code}` : '—'}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">
                      <span className={count > 0 ? 'text-[#16A34A] font-semibold' : 'text-[#D97706]'}>
                        {count > 0 ? `${count} sessions` : 'NOT CONFIGURED'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(sec)}
                        className="p-1.5 text-slate-500 hover:text-[#2563EB] rounded"
                        title="Edit section"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteSection(sec.id)}
                        className="p-1.5 text-slate-500 hover:text-[#DC2626] rounded ml-1"
                        title="Delete section"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
