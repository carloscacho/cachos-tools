'use client';

import { useMobile } from '@/contexts/MobileContext';

const FILE_TYPE_ICONS = {
  app: { emoji: '📱', label: 'App', color: 'text-violet-400' },
  component: { emoji: '🧩', label: 'Componentes', color: 'text-blue-400' },
  style: { emoji: '🎨', label: 'Estilos', color: 'text-pink-400' },
  config: { emoji: '⚙️', label: 'Config', color: 'text-gray-400' },
  util: { emoji: '🔧', label: 'Utilitários', color: 'text-amber-400' },
  asset: { emoji: '🖼️', label: 'Assets', color: 'text-emerald-400' },
  data: { emoji: '🗄️', label: 'Dados', color: 'text-cyan-400' },
  other: { emoji: '📁', label: 'Outros', color: 'text-base-content/40' },
};

export default function MobileStudentCard({ student, index }) {
  const { setSelectedMobileStudent, mobileAiEvaluations } = useMobile();

  const aiResult = mobileAiEvaluations[student.name];
  const nota = aiResult?.nota;
  const errorCount = aiResult?.errors?.filter(e => e.severity === 'error')?.length || 0;
  const warningCount = aiResult?.errors?.filter(e => e.severity === 'warning')?.length || 0;

  // Count files by type
  const typeCounts = {};
  for (const f of student.files) {
    typeCounts[f.type] = (typeCounts[f.type] || 0) + 1;
  }

  // Score ring for AI nota
  const R = 24;
  const CIRC = 2 * Math.PI * R;
  const dashOffset = nota != null ? CIRC * (1 - nota / 100) : CIRC;
  const scoreColor = nota != null
    ? nota >= 80 ? '#22c55e' : nota >= 60 ? '#3b82f6' : nota >= 40 ? '#f59e0b' : '#ef4444'
    : '#555';

  return (
    <div
      className="card bg-base-200 border border-base-300 shadow-sm hover:shadow-lg hover:border-violet-500/40 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer animate-[fadeInUp_.35s_ease_both]"
      style={{ animationDelay: `${index * 40}ms` }}
      onClick={() => setSelectedMobileStudent(student)}
    >
      <div className="card-body p-5 gap-3">
        {/* Header */}
        <div className="flex justify-between items-start">
          <div className="min-w-0">
            <h3 className="font-semibold text-sm truncate">{student.name}</h3>
            <p className="text-xs text-base-content/40">{student.files.length} arquivo(s)</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {errorCount > 0 && (
              <span className="badge badge-error badge-outline badge-xs gap-1" title={`${errorCount} erro(s)`}>
                ✕ {errorCount}
              </span>
            )}
            {warningCount > 0 && (
              <span className="badge badge-warning badge-outline badge-xs gap-1" title={`${warningCount} aviso(s)`}>
                ⚠ {warningCount}
              </span>
            )}
            {nota != null && (
              <span className={`badge badge-sm font-bold ${nota >= 80 ? 'badge-success' : nota >= 60 ? 'badge-info' : nota >= 40 ? 'badge-warning' : 'badge-error'}`}>
                {nota}
              </span>
            )}
          </div>
        </div>

        {/* Score ring + file breakdown */}
        <div className="flex items-center gap-3">
          <div className="relative w-[60px] h-[60px] shrink-0">
            <svg width="60" height="60" viewBox="0 0 60 60" className="score-ring-rotate">
              <circle cx="30" cy="30" r={R} fill="none" stroke="currentColor" strokeWidth="5" className="text-base-300" />
              {nota != null && (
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
              )}
            </svg>
            <div className="absolute inset-0 flex items-center justify-center text-xs font-bold" style={{ color: scoreColor }}>
              {nota != null ? `${nota}%` : '—'}
            </div>
          </div>

          <div className="flex-1 flex flex-col gap-1">
            {Object.entries(typeCounts).map(([type, count]) => {
              const info = FILE_TYPE_ICONS[type] || FILE_TYPE_ICONS.other;
              return (
                <div key={type} className="flex items-center gap-2 text-xs">
                  <span className="w-4 text-center">{info.emoji}</span>
                  <span className={`w-20 ${info.color} truncate`}>{info.label}</span>
                  <span className="font-semibold text-base-content/70">{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Action */}
        <button
          className="btn btn-ghost btn-xs gap-1 self-end"
          onClick={(e) => { e.stopPropagation(); setSelectedMobileStudent(student); }}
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
