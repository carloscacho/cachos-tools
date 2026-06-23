/**
 * CSV Export
 * ─────────────────────────────────────────────────────────────
 * Exporta resultados de avaliação para CSV.
 */

import { getConcept, SCORE_LABELS } from './htmlComparison';
import { countPlagiarismAlerts } from './plagiarism';

/**
 * Exporta dados dos alunos para CSV, incluindo scores e plágio.
 *
 * @param {Array} students - Lista de alunos com scores
 * @param {Array} plagiarismResults - Resultados de plágio
 */
export function exportCSV(students, plagiarismResults = []) {
  // Determine labels from first student's focus type
  const focusType = students[0]?.scores?.focusType || 'html';
  const labels = SCORE_LABELS[focusType] || SCORE_LABELS.html;

  const header = [
    'Nome',
    'Arquivo',
    'Tipo Foco',
    `Score Final (%)`,
    'Conceito',
    `${labels.dim1.label} (%)`,
    `${labels.dim2.label} (%)`,
    `${labels.dim3.label} (%)`,
    'Alertas de Plágio',
  ];

  const sortedStudents = [...students].sort((a, b) => a.name.localeCompare(b.name));
  const rows = sortedStudents.map(s => {
    const sLabels = SCORE_LABELS[s.scores?.focusType || 'html'] || SCORE_LABELS.html;
    return [
      s.name,
      s.fileName,
      sLabels.type,
      s.scores.final,
      getConcept(s.scores.final),
      s.scores.dim1,
      s.scores.dim2,
      s.scores.dim3,
      countPlagiarismAlerts(plagiarismResults, s.name),
    ];
  });

  const csv = [header, ...rows]
    .map(r => r.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');

  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `avaliacao_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
