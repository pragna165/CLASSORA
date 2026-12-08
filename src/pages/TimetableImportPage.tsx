import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Download, FileUp, Save, Trash2 } from 'lucide-react';
import { useClassora } from '../context/ClassoraContext';
import { WORKING_DAYS } from '../data/seedData';
import { validateEventCandidate } from '../services/availabilityEngine';
import { SAMPLE_CSV_TEMPLATE } from '../services/docxParser';
import { DayOfWeek, EventType, ImportBatchRow } from '../types';

export function TimetableImportPage() {
  const {
    db,
    importHistory,
    stageTimetableUpload,
    commitTimetableImport,
  } = useClassora();

  const [stagedBatchId, setStagedBatchId] = useState<string | null>(null);
  const [rows, setRows] = useState<ImportBatchRow[]>([]);
  const [sourceFilename, setSourceFilename] = useState<string>('');
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveSummary, setSaveSummary] = useState<string | null>(null);

  const revalidateRow = (row: ImportBatchRow): ImportBatchRow => {
    const warnings: string[] = [];
    if (!row.sectionId) warnings.push('Select a valid section');
    if (!row.roomId) warnings.push('Select a valid room');
    if (row.sectionId && row.roomId) {
      const check = validateEventCandidate(
        {
          sectionId: row.sectionId,
          sectionName: row.sectionName,
          subjectName: row.subjectName,
          facultyName: row.facultyName,
          day: row.day,
          startTime: row.startTime,
          endTime: row.endTime,
          roomId: row.roomId,
          eventType: row.eventType,
        },
        db.timetableEvents,
        db.rooms
      );
      if (!check.valid) warnings.push(...check.errors);
    }
    return { ...row, warnings };
  };

  const uploadAndStageFile = async (file: File) => {
    setError(null);
    setSaveSummary(null);
    setParsing(true);
    setSourceFilename(file.name);

    try {
      const res = await stageTimetableUpload(file);
      if (!res.ok || !res.batch) {
        setError(res.error ?? 'Unable to stage uploaded file on server.');
        setStagedBatchId(null);
        setRows([]);
        return;
      }

      setStagedBatchId(res.batch.id);
      setRows(res.batch.rows);
      if (res.batch.rows.length === 0) {
        setError(
          'No timetable tables or period headers (e.g. 8:30–9:25, P1–P4, Monday–Friday) were detected in this file.'
        );
      }
    } finally {
      setParsing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.docx') && !lower.endsWith('.csv')) {
      setError('Please upload a .docx Word timetable document or a .csv schedule file.');
      return;
    }
    await uploadAndStageFile(file);
  };

  const loadSampleTemplateIntoReview = async () => {
    const sampleFile = new File([SAMPLE_CSV_TEMPLATE], 'Sample_Unconfigured_Sections.csv', {
      type: 'text/csv',
    });
    await uploadAndStageFile(sampleFile);
  };

  const downloadCsvTemplate = () => {
    const blob = new Blob([SAMPLE_CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'classora_timetable_template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const updateRow = (id: string, patch: Partial<ImportBatchRow>) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const merged = { ...r, ...patch };
        if (patch.sectionId) {
          const sec = db.sections.find((s) => s.id === patch.sectionId);
          if (sec) merged.sectionName = sec.name;
        }
        if (patch.roomId) {
          const rm = db.rooms.find((room) => room.id === patch.roomId);
          if (rm) merged.roomCode = rm.code;
        }
        return revalidateRow(merged);
      })
    );
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleCommitSelected = async () => {
    if (!stagedBatchId) {
      setError('Upload or stage a timetable file before committing.');
      return;
    }
    const selectedRows = rows.filter((r) => r.selected && r.roomId && r.sectionId);
    if (selectedRows.length === 0) {
      setError('Select at least one valid row with an assigned section and room.');
      return;
    }

    setError(null);
    setCommitting(true);
    try {
      const res = await commitTimetableImport(stagedBatchId, rows);
      if (!res.ok || !res.batch) {
        setError(res.error ?? 'Import commit failed. Existing timetable was preserved.');
        return;
      }

      setSaveSummary(
        `Committed ${res.batch.addedCount} timetable records from ${res.batch.filename}. ${res.batch.skippedCount} skipped due to conflicts or invalid fields.`
      );
      setStagedBatchId(null);
      setRows([]);
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
          Timetable Document Import (.DOCX & .CSV)
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Upload department Word documents (such as 1st Year.docx, 2nd Year.docx, AIML TT.docx, AIDS TT.docx) or CSV files to the backend staging pipeline, resolve conflicts inline, and commit safely.
        </p>
      </div>

      {/* Upload Box */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <label className="flex-1 flex flex-col items-center justify-center px-6 py-8 border-2 border-dashed border-slate-300 hover:border-[#2563EB] rounded-xl bg-[#F7F8FC] cursor-pointer transition-colors">
            <FileUp className="w-8 h-8 text-[#2563EB] mb-2" />
            <span className="text-sm font-semibold text-[#101828]">
              {parsing ? 'Uploading and staging on server...' : 'Choose a .docx or .csv timetable file'}
            </span>
            <span className="text-xs text-slate-500 mt-1">
              Supports 1st Year.docx, 2nd Year.docx, AIML TT.docx, AIDS TT.docx, or CSV schedules (max 5 MB)
            </span>
            <input
              type="file"
              accept=".docx,.csv"
              disabled={parsing || committing}
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="text-slate-500">
            Extracted records are validated against live server schedules and staged before any commit.
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={parsing || committing}
              onClick={() => void loadSampleTemplateIntoReview()}
              className="px-3 py-1.5 font-semibold text-[#2563EB] bg-blue-50 hover:bg-blue-100 disabled:opacity-60 rounded-lg transition-colors"
            >
              Preview Sample CSV Staging
            </button>
            <button
              type="button"
              onClick={downloadCsvTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200/70 rounded-lg transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download CSV Template</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-[#DC2626]">
            {error}
          </div>
        )}
        {saveSummary && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-[#16A34A] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{saveSummary}</span>
          </div>
        )}
      </div>

      {/* Review Staging Table */}
      {rows.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#101828]">
                Staged Preview — {sourceFilename}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {rows.filter((r) => r.selected).length} of {rows.length} rows selected for commit. Correct any missing rooms or sections inline before saving.
              </p>
            </div>
            <button
              type="button"
              disabled={committing}
              onClick={() => void handleCommitSelected()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-green-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>{committing ? 'Committing...' : 'Save Selected to Timetable'}</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 font-semibold text-slate-500">
                  <th className="py-3 px-3">Use</th>
                  <th className="py-3 px-3">Section</th>
                  <th className="py-3 px-3">Day</th>
                  <th className="py-3 px-3">Time</th>
                  <th className="py-3 px-3">Subject</th>
                  <th className="py-3 px-3">Assigned Room</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Validation</th>
                  <th className="py-3 px-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className={row.warnings.length > 0 ? 'bg-amber-50/35' : ''}>
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={(e) => updateRow(row.id, { selected: e.target.checked })}
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={row.sectionId}
                        onChange={(e) => updateRow(row.id, { sectionId: e.target.value })}
                        className="px-2 py-1 border border-slate-200 rounded bg-white"
                      >
                        <option value="">-- Select --</option>
                        {db.sections.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={row.day}
                        onChange={(e) => updateRow(row.id, { day: e.target.value as DayOfWeek })}
                        className="px-2 py-1 border border-slate-200 rounded bg-white"
                      >
                        {WORKING_DAYS.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.short}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-mono">
                      <input
                        type="time"
                        value={row.startTime}
                        onChange={(e) => updateRow(row.id, { startTime: e.target.value })}
                        className="px-1.5 py-1 border border-slate-200 rounded bg-white mr-1"
                      />
                      <input
                        type="time"
                        value={row.endTime}
                        onChange={(e) => updateRow(row.id, { endTime: e.target.value })}
                        className="px-1.5 py-1 border border-slate-200 rounded bg-white"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        value={row.subjectName}
                        onChange={(e) => updateRow(row.id, { subjectName: e.target.value })}
                        className="w-40 px-2 py-1 border border-slate-200 rounded bg-white"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={row.roomId}
                        onChange={(e) => updateRow(row.id, { roomId: e.target.value })}
                        className="px-2 py-1 border border-slate-200 rounded bg-white"
                      >
                        <option value="">-- Select Room --</option>
                        {db.rooms.map((rm) => (
                          <option key={rm.id} value={rm.id}>
                            {rm.code} ({rm.name})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={row.eventType}
                        onChange={(e) => updateRow(row.id, { eventType: e.target.value as EventType })}
                        className="px-2 py-1 border border-slate-200 rounded bg-white"
                      >
                        <option value="LECTURE">LECTURE</option>
                        <option value="LAB">LAB</option>
                        <option value="SEMINAR">SEMINAR</option>
                        <option value="TUTORIAL">TUTORIAL</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3 max-w-[220px]">
                      {row.warnings.length === 0 ? (
                        <span className="text-[#16A34A] font-medium">Ready</span>
                      ) : (
                        <span className="text-[#D97706] inline-flex items-start gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{row.warnings.join('; ')}</span>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => removeRow(row.id)}
                        className="p-1 text-slate-400 hover:text-[#DC2626]"
                        title="Discard row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Import History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-[#101828] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#2563EB]" />
              <span>Import Staging & Commit History</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Server-recorded upload batches, status transitions, and added session counts.
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs text-slate-500">
            {importHistory.length} batches
          </span>
        </div>

        {importHistory.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No timetable document imports have been staged yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 font-semibold text-slate-500">
                  <th className="py-3 px-4">File</th>
                  <th className="py-3 px-4">Format</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Rows (Added / Skipped)</th>
                  <th className="py-3 px-4">Uploaded By</th>
                  <th className="py-3 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {importHistory.map((batch) => (
                  <tr key={batch.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-semibold text-[#101828]">{batch.filename}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">{batch.fileType}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-semibold ${
                          batch.status === 'COMMITTED'
                            ? 'text-[#16A34A]'
                            : batch.status === 'FAILED'
                              ? 'text-[#DC2626]'
                              : 'text-[#D97706]'
                        }`}
                      >
                        {batch.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                      {batch.rows.length} total · {batch.addedCount} added · {batch.skippedCount} skipped
                    </td>
                    <td className="py-3 px-4 text-slate-600">{batch.uploadedByEmail}</td>
                    <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {new Date(batch.committedAt ?? batch.uploadedAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
