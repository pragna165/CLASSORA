import React, { useState } from 'react';
import { BookOpen, Edit2, Plus, X } from 'lucide-react';
import { useClassora } from '../context/ClassoraContext';
import { Course } from '../types';

export function CourseManagementPage() {
  const { db, addCourse, updateCourse } = useClassora();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('AIML');
  const [duration, setDuration] = useState('4 Years');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const openEdit = (course: Course) => {
    setEditing(course);
    setCode(course.code);
    setName(course.name);
    setCategory(course.category);
    setDuration(course.duration);
    setDescription(course.description);
    setError(null);
    setShowForm(true);
  };

  const openNew = () => {
    setEditing(null);
    setCode('');
    setName('');
    setCategory('AIML');
    setDuration('4 Years');
    setDescription('');
    setError(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (editing) {
      const res = await updateCourse({
        ...editing,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        category: category.trim().toUpperCase(),
        duration: duration.trim(),
        description: description.trim(),
      });
      if (!res.ok) {
        setError(res.error ?? 'Unable to update course.');
        return;
      }
    } else {
      const res = await addCourse({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        category: category.trim().toUpperCase(),
        duration: duration.trim(),
        description: description.trim(),
      });
      if (!res.ok) {
        setError(res.error ?? 'Unable to add course.');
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
            Course Category Management
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Academic course categories (AIML, AIDS, PUC) and their linked sections.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg self-start"
        >
          <Plus className="w-4 h-4" />
          <span>Add Course</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-display text-base font-bold text-[#101828]">
              {editing ? `Edit ${editing.code}` : 'Add Course Category'}
            </h3>
            <button type="button" onClick={() => setShowForm(false)} className="text-slate-400">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Course Code</label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Course Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Duration</label>
              <input
                type="text"
                required
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          {error && <div className="text-xs text-[#DC2626]">{error}</div>}
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] rounded-lg"
          >
            Save Course
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {db.courses.map((course) => {
          const sections = db.sections.filter((s) => s.courseId === course.id);
          const eventsCount = db.timetableEvents.filter((e) =>
            sections.some((s) => s.id === e.sectionId)
          ).length;

          return (
            <div key={course.id} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-xs font-mono font-bold text-[#2563EB]">
                    <BookOpen className="w-4 h-4" />
                    <span>{course.code}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(course)}
                    className="p-1 text-slate-400 hover:text-[#101828]"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-[#101828]">
                  {course.name}
                </h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                  {course.description}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Duration</span>
                  <span className="font-semibold text-[#101828]">{course.duration}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Sections ({sections.length})</span>
                  <span className="font-medium text-[#101828]">
                    {sections.map((s) => s.name).join(', ') || 'None'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Weekly Sessions</span>
                  <span className="font-mono tabular-nums font-semibold text-[#101828]">
                    {eventsCount}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
