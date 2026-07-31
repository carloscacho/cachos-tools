'use client';

import { getConcept, getScoreColor, SCORE_LABELS } from '@/utils/htmlComparison';
import { countPlagiarismAlerts } from '@/utils/plagiarism';
import { useApp } from '@/contexts/AppContext';

const CONCEPT_COLORS = {
  A: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  B: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  C: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  D: 'bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300 border-orange-200 dark:border-orange-800',
  F: 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300 border-rose-200 dark:border-rose-800',
};

export default function StudentCard({ student, index }) {
  const { plagiarismResults, setSelectedStudent } = useApp();
  const { final, dim1, dim2, dim3, focusType = 'html' } = student.scores;
  const concept = getConcept(final);
  const scoreColor = getScoreColor(final);
  const labels = SCORE_LABELS[focusType] || SCORE_LABELS.html;
  const plagCount = countPlagiarismAlerts(plagiarismResults, student.name);

  const R = 24;
  const CIRC = 2 * Math.PI * R;
  const dashOffset = CIRC * (1 - final / 100);

  return (
    <div
      className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-indigo-400 dark:hover:border-indigo-500 hover:-translate-y-1 transition-all duration-300 cursor-pointer animate-[fadeInUp_.35s_ease_both] flex flex-col overflow-hidden"
      style={{ animationDelay: `${index * 40}ms` }}
      onClick={() => setSelectedStudent(student)}
    >
      <div className="p-5 flex-1 flex flex-col gap-4">
        {/* Header */}
        <div className="flex justify-between items-start">
          <div className="min-w-0 pr-2">
            <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">{student.name}</h3>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">{student.fileName}</p>
          </div>
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <span className={`px-2 py-0.5 rounded text-xs font-bold border ${CONCEPT_COLORS[concept] || 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}>
              {concept}
            </span>
            {plagCount > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800 animate-pulse flex items-center gap-1" title={`${plagCount} alerta(s)`}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                {plagCount}
              </span>
            )}
          </div>
        </div>

        {/* Score ring + breakdown */}
        <div className="flex items-center gap-4 mt-2">
          <div className="relative w-[60px] h-[60px] shrink-0">
            <svg width="60" height="60" viewBox="0 0 60 60" className="-rotate-90">
              <circle cx="30" cy="30" r={R} fill="none" stroke="currentColor" strokeWidth="5" className="text-slate-200 dark:text-slate-700" />
              <circle
                cx="30" cy="30" r={R}
                fill="none"
                stroke={scoreColor}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={CIRC}
                strokeDashoffset={dashOffset}
                className="transition-all duration-1000 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center text-xs font-black" style={{ color: scoreColor }}>
              {final}%
            </div>
          </div>

          <div className="flex-1 flex flex-col gap-2.5">
            {[
              { label: labels.dim1.label, val: dim1, color: 'bg-indigo-500' },
              { label: labels.dim2.label, val: dim2, color: 'bg-sky-500' },
              { label: labels.dim3.label, val: dim3, color: 'bg-emerald-500' },
            ].map(b => (
              <div key={b.label} className="flex items-center gap-2 text-xs">
                <span className="w-16 text-slate-500 dark:text-slate-400 font-medium truncate shrink-0">{b.label}</span>
                <div className="flex-1 bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                  <div className={`${b.color} h-1.5 rounded-full`} style={{ width: `${b.val}%` }}></div>
                </div>
                <span className="w-7 text-right font-bold text-slate-700 dark:text-slate-300 shrink-0">{b.val}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      
      {/* Action Footer */}
      <div className="px-5 py-3 bg-slate-100 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex justify-end">
        <button
          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 flex items-center gap-1.5 transition-colors"
          onClick={(e) => { e.stopPropagation(); setSelectedStudent(student); }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          Ver Detalhes
        </button>
      </div>
    </div>
  );
}
