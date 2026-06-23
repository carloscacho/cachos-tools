'use client';

import { useApp } from '@/contexts/AppContext';

export default function StatsSection() {
  const { students, plagiarismResults } = useApp();
  if (students.length === 0) return null;

  const avg = Math.round(students.reduce((a, s) => a + s.scores.final, 0) / students.length);
  const best = Math.max(...students.map(s => s.scores.final));
  const worst = Math.min(...students.map(s => s.scores.final));
  const plagAlerts = plagiarismResults.filter(r => r.isSuspect).length;

  const stats = [
    {
      label: 'Alunos', value: students.length, color: 'text-primary', bgColor: 'bg-primary/10',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
    {
      label: 'Média da Turma', value: `${avg}%`, color: 'text-info', bgColor: 'bg-info/10',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
        </svg>
      ),
    },
    {
      label: 'Melhor Nota', value: `${best}%`, color: 'text-success', bgColor: 'bg-success/10',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      ),
    },
    {
      label: 'Pior Nota', value: `${worst}%`, color: 'text-error', bgColor: 'bg-error/10',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      ),
    },
  ];

  return (
    <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
      {stats.map((s, i) => (
        <div key={i} className="card bg-base-200 border border-base-300 p-4 flex flex-row items-center gap-3">
          <div className={`w-10 h-10 rounded-xl ${s.bgColor} ${s.color} flex items-center justify-center shrink-0`}>
            {s.icon}
          </div>
          <div>
            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-base-content/50">{s.label}</div>
          </div>
        </div>
      ))}

      {plagAlerts > 0 && (
        <div className="card bg-warning/10 border border-warning/30 p-4 flex flex-row items-center gap-3 animate-pulse">
          <div className="w-10 h-10 rounded-xl bg-warning/20 text-warning flex items-center justify-center shrink-0">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <div>
            <div className="text-2xl font-bold text-warning">{plagAlerts}</div>
            <div className="text-xs text-warning/70">Alertas de Plágio</div>
          </div>
        </div>
      )}
    </section>
  );
}
