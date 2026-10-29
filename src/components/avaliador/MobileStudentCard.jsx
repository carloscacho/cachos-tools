'use client';

import { useMobile } from '@/contexts/MobileContext';
import { useGrading } from '@/contexts/GradingContext';

const FILE_TYPE_ICONS = {
  app: { emoji: '📱', label: 'App', color: 'text-violet-500 dark:text-violet-400' },
  component: { emoji: '🧩', label: 'Componentes', color: 'text-blue-500 dark:text-blue-400' },
  style: { emoji: '🎨', label: 'Estilos', color: 'text-pink-500 dark:text-pink-400' },
  config: { emoji: '⚙️', label: 'Config', color: 'text-slate-500 dark:text-slate-400' },
  util: { emoji: '🔧', label: 'Utilitários', color: 'text-amber-500 dark:text-amber-400' },
  asset: { emoji: '🖼️', label: 'Assets', color: 'text-emerald-500 dark:text-emerald-400' },
  data: { emoji: '🗄️', label: 'Dados', color: 'text-cyan-500 dark:text-cyan-400' },
  other: { emoji: '📁', label: 'Outros', color: 'text-slate-400' },
};

export default function MobileStudentCard({ student, index }) {
  const { setSelectedMobileStudent, mobileAiEvaluations, countMobilePlagiarismAlerts } = useMobile();
  const { getGrading } = useGrading();

  const plagCount = countMobilePlagiarismAlerts(student.name);
  const grading = getGrading(student.name);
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
    ? nota >= 80 ? '#10b981' : nota >= 60 ? '#0ea5e9' : nota >= 40 ? '#f59e0b' : '#ef4444'
    : '#94a3b8';

  return (
    <div
      className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-violet-400 dark:hover:border-violet-500 hover:-translate-y-1 transition-all duration-300 cursor-pointer animate-[fadeInUp_.35s_ease_both] flex flex-col overflow-hidden"
      style={{ animationDelay: `${index * 40}ms` }}
      onClick={() => setSelectedMobileStudent(student)}
    >
      <div className="p-5 flex-1 flex flex-col gap-4">
        {/* Header */}
        <div className="flex justify-between items-start">
          <div className="min-w-0 pr-2">
            <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">{student.name}</h3>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">{student.files.length} arquivo(s)</p>
          </div>
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            {nota != null && (
              <span className={`px-2 py-0.5 rounded text-xs font-bold border ${
                nota >= 80 ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-800' : 
                nota >= 60 ? 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-900/50 dark:text-sky-300 dark:border-sky-800' : 
                nota >= 40 ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-800' : 
                'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-900/50 dark:text-rose-300 dark:border-rose-800'
              }`}>
                {nota}
              </span>
            )}
            {errorCount > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-900/30 dark:text-rose-400 dark:border-rose-800 flex items-center gap-1" title={`${errorCount} erro(s)`}>
                ✕ {errorCount}
              </span>
            )}
            {warningCount > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800 flex items-center gap-1" title={`${warningCount} aviso(s)`}>
                ⚠ {warningCount}
              </span>
            )}
            {grading.plagio && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-900/30 dark:text-rose-400 dark:border-rose-800">
                Plágio
              </span>
            )}
            {plagCount > 0 && !grading.plagio && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800 animate-pulse flex items-center gap-1" title={`${plagCount} suspeita(s) de plágio`}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                {plagCount}
              </span>
            )}
          </div>
        </div>

        {/* Score ring + file breakdown */}
        <div className="flex items-center gap-4 mt-2">
          <div className="relative w-[60px] h-[60px] shrink-0">
            <svg width="60" height="60" viewBox="0 0 60 60" className="-rotate-90">
              <circle cx="30" cy="30" r={R} fill="none" stroke="currentColor" strokeWidth="5" className="text-slate-200 dark:text-slate-700" />
              {nota != null && (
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
              )}
            </svg>
            <div className="absolute inset-0 flex items-center justify-center text-xs font-black" style={{ color: nota != null ? scoreColor : 'currentColor' }}>
              {nota != null ? `${nota}%` : '—'}
            </div>
          </div>

          <div className="flex-1 flex flex-col gap-1.5 overflow-hidden">
            {Object.entries(typeCounts).map(([type, count]) => {
              const info = FILE_TYPE_ICONS[type] || FILE_TYPE_ICONS.other;
              return (
                <div key={type} className="flex items-center gap-2 text-xs">
                  <span className="w-4 text-center shrink-0">{info.emoji}</span>
                  <span className={`w-20 ${info.color} font-medium truncate shrink-0`}>{info.label}</span>
                  <span className="font-bold text-slate-700 dark:text-slate-300 ml-auto">{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      
      {/* Action Footer */}
      <div className="px-5 py-3 bg-slate-100 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex justify-end mt-auto">
        <button
          className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:text-violet-700 dark:hover:text-violet-300 flex items-center gap-1.5 transition-colors"
          onClick={(e) => { e.stopPropagation(); setSelectedMobileStudent(student); }}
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
