'use client';

import { usePrint } from '@/contexts/PrintContext';
import { useGrading } from '@/contexts/GradingContext';

export default function PrintStudentCard({ student, index }) {
  const { setSelectedPrintStudent, countPrintPlagiarismAlerts } = usePrint();
  const { getGrading } = useGrading();

  const plagCount = countPrintPlagiarismAlerts(student.name);
  const grading = getGrading(student.name);
  const hasGrade = grading.nota !== '';
  const thumbnail = student.images[0]?.dataUrl;

  return (
    <div
      className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-fuchsia-400 dark:hover:border-fuchsia-500 hover:-translate-y-1 transition-all duration-300 cursor-pointer animate-[fadeInUp_.35s_ease_both] flex flex-col overflow-hidden"
      style={{ animationDelay: `${index * 40}ms` }}
      onClick={() => setSelectedPrintStudent(student)}
    >
      <div className="p-4 flex-1 flex flex-col gap-3">
        {/* Thumbnail */}
        <div className="w-full h-36 rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          {thumbnail ? (
            <img
              src={thumbnail}
              alt={student.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-slate-400 dark:text-slate-500 text-sm font-medium">
              Sem print
            </div>
          )}
        </div>

        {/* Header */}
        <div className="flex justify-between items-start mt-2">
          <div className="min-w-0 pr-2">
            <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">{student.name}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {student.images.length} print{student.images.length !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            {hasGrade && (
              <span className={`px-2 py-0.5 rounded text-xs font-bold border ${
                grading.nota >= 70 ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-800' :
                grading.nota >= 50 ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-800' :
                'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-900/50 dark:text-rose-300 dark:border-rose-800'
              }`}>
                {grading.nota}
              </span>
            )}
            {grading.plagio && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-900/30 dark:text-rose-400 dark:border-rose-800">
                Plágio
              </span>
            )}
            {plagCount > 0 && !grading.plagio && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800 animate-pulse flex items-center gap-1" title={`${plagCount} alerta(s)`}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                {plagCount}
              </span>
            )}
          </div>
        </div>

        {/* Comment preview */}
        {grading.comentario && (
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate mt-1" title={grading.comentario}>
            💬 {grading.comentario}
          </p>
        )}
      </div>

      {/* Action Footer */}
      <div className="px-5 py-3 bg-slate-100 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex justify-end mt-auto">
        <button
          className="text-xs font-semibold text-fuchsia-600 dark:text-fuchsia-400 hover:text-fuchsia-700 dark:hover:text-fuchsia-300 flex items-center gap-1.5 transition-colors"
          onClick={(e) => { e.stopPropagation(); setSelectedPrintStudent(student); }}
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
