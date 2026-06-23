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
      className="card bg-base-200 border border-base-300 shadow-sm hover:shadow-lg hover:border-primary/40 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer animate-[fadeInUp_.35s_ease_both]"
      style={{ animationDelay: `${index * 40}ms` }}
      onClick={() => setSelectedPrintStudent(student)}
    >
      <div className="card-body p-4 gap-3">
        {/* Thumbnail */}
        <div className="w-full h-36 rounded-lg overflow-hidden bg-base-300 border border-base-300">
          {thumbnail ? (
            <img
              src={thumbnail}
              alt={student.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-base-content/30 text-sm">
              Sem print
            </div>
          )}
        </div>

        {/* Header */}
        <div className="flex justify-between items-start">
          <div className="min-w-0">
            <h3 className="font-semibold text-sm truncate">{student.name}</h3>
            <p className="text-xs text-base-content/40">
              {student.images.length} print{student.images.length !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {plagCount > 0 && (
              <span className="badge badge-warning badge-outline badge-xs gap-1 animate-pulse" title={`${plagCount} alerta(s)`}>
                ⚠ {plagCount}
              </span>
            )}
            {grading.plagio && (
              <span className="badge badge-error badge-xs font-bold">Plágio</span>
            )}
            {hasGrade && (
              <span className={`badge badge-sm font-bold ${
                grading.nota >= 70 ? 'badge-success' :
                grading.nota >= 50 ? 'badge-warning' :
                'badge-error'
              }`}>
                {grading.nota}
              </span>
            )}
          </div>
        </div>

        {/* Comment preview */}
        {grading.comentario && (
          <p className="text-xs text-base-content/40 truncate" title={grading.comentario}>
            💬 {grading.comentario}
          </p>
        )}

        {/* Action */}
        <button
          className="btn btn-ghost btn-xs gap-1 self-end"
          onClick={(e) => { e.stopPropagation(); setSelectedPrintStudent(student); }}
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
