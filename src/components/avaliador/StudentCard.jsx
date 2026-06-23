'use client';

import { getConcept, getScoreColor, SCORE_LABELS } from '@/utils/htmlComparison';
import { countPlagiarismAlerts } from '@/utils/plagiarism';
import { useApp } from '@/contexts/AppContext';

const CONCEPT_BADGE = {
  A: 'badge-success',
  B: 'badge-info',
  C: 'badge-warning',
  D: 'badge-accent',
  F: 'badge-error',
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
      className="card bg-base-200 border border-base-300 shadow-sm hover:shadow-lg hover:border-primary/40 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer animate-[fadeInUp_.35s_ease_both]"
      style={{ animationDelay: `${index * 40}ms` }}
      onClick={() => setSelectedStudent(student)}
    >
      <div className="card-body p-5 gap-3">
        {/* Header */}
        <div className="flex justify-between items-start">
          <div className="min-w-0">
            <h3 className="font-semibold text-sm truncate">{student.name}</h3>
            <p className="text-xs text-base-content/40 truncate">{student.fileName}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {plagCount > 0 && (
              <span className="badge badge-warning badge-outline badge-xs gap-1 animate-pulse" title={`${plagCount} alerta(s)`}>
                ⚠ {plagCount}
              </span>
            )}
            <span className={`badge ${CONCEPT_BADGE[concept] || 'badge-ghost'} badge-sm font-bold`}>{concept}</span>
          </div>
        </div>

        {/* Score ring + breakdown */}
        <div className="flex items-center gap-3">
          <div className="relative w-[60px] h-[60px] shrink-0">
            <svg width="60" height="60" viewBox="0 0 60 60" className="score-ring-rotate">
              <circle cx="30" cy="30" r={R} fill="none" stroke="currentColor" strokeWidth="5" className="text-base-300" />
              <circle
                cx="30" cy="30" r={R}
                fill="none"
                stroke={scoreColor}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={CIRC}
                strokeDashoffset={dashOffset}
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center text-xs font-bold" style={{ color: scoreColor }}>
              {final}%
            </div>
          </div>

          <div className="flex-1 flex flex-col gap-1.5">
            {[
              { label: labels.dim1.label, val: dim1, cls: 'progress-primary' },
              { label: labels.dim2.label, val: dim2, cls: 'progress-info' },
              { label: labels.dim3.label, val: dim3, cls: 'progress-success' },
            ].map(b => (
              <div key={b.label} className="flex items-center gap-2 text-xs">
                <span className="w-16 text-base-content/50 shrink-0">{b.label}</span>
                <progress className={`progress ${b.cls} w-full h-1`} value={b.val} max="100" />
                <span className="w-8 text-right font-semibold">{b.val}%</span>
              </div>
            ))}
          </div>
        </div>

        {/* Action */}
        <button
          className="btn btn-ghost btn-xs gap-1 self-end"
          onClick={(e) => { e.stopPropagation(); setSelectedStudent(student); }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          Detalhes
        </button>
      </div>
    </div>
  );
}
