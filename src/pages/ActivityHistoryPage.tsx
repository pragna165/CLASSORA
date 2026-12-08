import React, { useMemo, useState } from 'react';
import { Activity, Search } from 'lucide-react';
import { useClassora } from '../context/ClassoraContext';

export function ActivityHistoryPage() {
  const { db } = useClassora();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.activityLogs.filter((log) => {
      if (typeFilter !== 'ALL' && log.targetType !== typeFilter) return false;
      if (
        q &&
        !`${log.details} ${log.actorName} ${log.targetLabel} ${log.action}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [db.activityLogs, query, typeFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#101828] tracking-tight">
          Administrative Activity History
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Chronological audit trail of room edits, timetable updates, imports, and user changes.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg self-start"
        >
          <option value="ALL">All Categories</option>
          <option value="TIMETABLE">Timetable</option>
          <option value="ROOM">Rooms</option>
          <option value="COURSE">Courses</option>
          <option value="SECTION">Sections</option>
          <option value="FACULTY">Faculty</option>
          <option value="SYSTEM">System</option>
        </select>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search audit logs..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No matching administrative log entries found.
          </div>
        ) : (
          filteredLogs.map((log) => (
            <div
              key={log.id}
              className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <Activity className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
                <div>
                  <div className="text-sm font-medium text-[#101828]">{log.details}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {log.actorName} ({log.actorEmail}) · {log.action} · {log.targetLabel}
                  </div>
                </div>
              </div>
              <div className="font-mono tabular-nums text-xs text-slate-400 whitespace-nowrap">
                {new Date(log.timestamp).toLocaleString()}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
