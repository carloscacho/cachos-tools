'use client';

import { useToast } from '@/contexts/ToastContext';
import { useCourseGroups } from '@/hooks/useCourseGroups';

/**
 * Campo de cursos de destino (URLs ou IDs) + grupos salvos + lista reconhecida.
 * `value`/`onChange` normalmente vêm de useSharedCourses().
 */
export function CourseTargets({ value, onChange, courseIds, label = 'URLs ou IDs dos cursos destino' }) {
  const toast = useToast();
  const { groups, mounted } = useCourseGroups();

  const handleGroupSelect = (e) => {
    const group = groups.find(g => g.id === e.target.value);
    if (group) {
      onChange(group.courses.join('\n'));
      toast.success(`Grupo "${group.name}" carregado!`);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div>
        <div className="flex justify-between items-center mb-1 gap-2">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label>
          {mounted && groups.length > 0 && (
            <select
              onChange={handleGroupSelect}
              className="text-xs p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-600 dark:text-slate-300"
              value=""
            >
              <option value="" disabled>Selecionar Grupo Salvo...</option>
              {groups.map(g => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          )}
        </div>
        <textarea
          className="w-full h-32 p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono text-sm resize-none"
          placeholder={`Cole as URLs ou IDs dos cursos, um por linha. Ex:\nhttps://presencial.ifms.edu.br/course/view.php?id=5560\n5561\n5562`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>

      <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-700 overflow-y-auto max-h-56">
        <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3 border-b border-slate-200 dark:border-slate-700 pb-2">
          Cursos Reconhecidos: {courseIds.length > 0 && <span className="text-slate-400">({courseIds.length})</span>}
        </h3>
        {courseIds.length === 0 ? (
          <div className="text-center py-8 text-slate-400 text-sm">Nenhum curso válido inserido.</div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {courseIds.map(id => (
              <span key={id} className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                ID: {id}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
