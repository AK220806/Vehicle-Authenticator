import React from 'react';
import { Search, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';

export function SearchBar({ value, onChange, placeholder = 'Search by code, name, route, or plate...' }) {
  return (
    <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-md">
      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl bg-white border border-slate-200 pl-10 pr-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 shadow-xs focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition"
      />
    </div>
  );
}

export function Pagination({ currentPage, totalItems, pageSize = 5, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems === 0) return null;

  const start = (currentPage - 1) * pageSize + 1;
  const end = Math.min(totalItems, currentPage * pageSize);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-slate-200 text-xs text-slate-600">
      <span>
        Showing <strong>{start}</strong>–<strong>{end}</strong> of <strong>{totalItems}</strong>
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-slate-700 font-medium cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </button>
        <span className="px-2.5 py-1 font-mono text-[11px] bg-slate-100 rounded-lg text-slate-700">
          {currentPage} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-slate-700 font-medium cursor-pointer"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function PageLoader({ label = 'Loading fleet data...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-slate-500 gap-2.5">
      <Loader2 className="w-7 h-7 animate-spin text-sky-500" />
      <span className="text-xs font-medium">{label}</span>
    </div>
  );
}

export function InlineSpinner() {
  return <Loader2 className="w-3.5 h-3.5 animate-spin inline-block" />;
}
