'use client';

import { createContext, useContext, useState, useCallback, useEffect } from 'react';

const GradingContext = createContext(null);

export function useGrading() {
  const ctx = useContext(GradingContext);
  if (!ctx) throw new Error('useGrading must be used within GradingProvider');
  return ctx;
}

/**
 * GradingProvider
 * ─────────────────────────────────────────────────────────────
 * Armazena notas manuais, comentários e confirmações de plágio.
 *
 * gradings: { [studentName]: { nota: number|'', comentario: string, plagio: boolean } }
 */
export function GradingProvider({ children }) {
  const [gradings, setGradings] = useState({});
  const [allowPairs, setAllowPairs] = useState(false);

  // Bloqueia o recarregamento/fechamento da página se houver correções
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (Object.keys(gradings).length > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [gradings]);

  const getGrading = useCallback((name) => {
    return gradings[name] || { nota: '', comentario: '', plagio: false };
  }, [gradings]);

  const setGrade = useCallback((name, nota) => {
    setGradings(prev => ({
      ...prev,
      [name]: { ...(prev[name] || { nota: '', comentario: '', plagio: false }), nota },
    }));
  }, []);

  const setComment = useCallback((name, comentario) => {
    setGradings(prev => ({
      ...prev,
      [name]: { ...(prev[name] || { nota: '', comentario: '', plagio: false, dupla: '' }), comentario },
    }));
  }, []);

  const setDupla = useCallback((name, dupla) => {
    setGradings(prev => ({
      ...prev,
      [name]: { ...(prev[name] || { nota: '', comentario: '', plagio: false, dupla: '' }), dupla },
    }));
  }, []);

  const confirmPlagiarism = useCallback((studentA, studentB) => {
    setGradings(prev => {
      const a = prev[studentA] || { nota: '', comentario: '', plagio: false };
      const b = prev[studentB] || { nota: '', comentario: '', plagio: false };

      const plagioMsgA = `Plágio na atividade com ${studentB}`;
      const plagioMsgB = `Plágio na atividade com ${studentA}`;

      const commentA = a.comentario
        ? (a.comentario.includes(plagioMsgA) ? a.comentario : `${a.comentario}. ${plagioMsgA}`)
        : plagioMsgA;
      const commentB = b.comentario
        ? (b.comentario.includes(plagioMsgB) ? b.comentario : `${b.comentario}. ${plagioMsgB}`)
        : plagioMsgB;

      return {
        ...prev,
        [studentA]: { nota: 20, comentario: commentA, plagio: true },
        [studentB]: { nota: 20, comentario: commentB, plagio: true },
      };
    });
  }, []);

  /**
   * Monta as linhas finais de notas (pastas vazias, duplas, ordenação).
   * Retorna [{ nome, nota: string, comentario: string, plagio: boolean }].
   */
  const buildGradingRows = useCallback((students) => {
    const allRows = new Map();

    // 1. First pass: regular grades
    for (const s of students) {
      const g = gradings[s.name] || { nota: '', comentario: '', plagio: false, dupla: '' };
      let nota = g.nota !== '' && g.nota != null ? String(g.nota) : '';
      let comentario = String(g.comentario || '');
      let plagio = !!g.plagio;

      if (s.isEmpty && nota === '') {
        nota = '20';
        comentario = 'era para enviar o codigo';
        plagio = false;
      }

      allRows.set(s.name, { nome: s.name, nota, comentario, plagio });
    }

    // 2. Second pass: apply duplas
    if (allowPairs) {
      for (const s of students) {
        const g = gradings[s.name];
        if (g && g.dupla && g.dupla.trim() !== '') {
          const duplaName = g.dupla.trim();
          const nota = g.nota !== '' && g.nota != null ? String(g.nota) : '';
          const comentario = String(g.comentario || '');
          const duplaComentario = comentario ? `${comentario} (Nota da dupla com ${s.name})` : `Nota da dupla com ${s.name}`;

          allRows.set(duplaName, { nome: duplaName, nota, comentario: duplaComentario, plagio: !!g.plagio });
        }
      }
    }

    // Sort alphabetically by name
    return Array.from(allRows.values()).sort((a, b) => a.nome.localeCompare(b.nome));
  }, [gradings, allowPairs]);

  const exportGradingCSV = useCallback((students, folderName = '') => {
    const cleanComment = (str) => String(str || '').replace(/;/g, ',').replace(/\n/g, ' ');
    const rows = buildGradingRows(students).map(r =>
      `${r.nome};${r.nota};${cleanComment(r.comentario)};${r.plagio ? 'sim' : 'não'}`
    );

    const header = 'nome;nota;comentario;plagio';
    const csv = [header, ...rows].join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const namePrefix = folderName ? `${folderName}_` : '';
    a.download = `notas_${namePrefix}${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [buildGradingRows]);

  const value = {
    gradings,
    allowPairs,
    setAllowPairs,
    getGrading,
    setGrade,
    setComment,
    setDupla,
    confirmPlagiarism,
    buildGradingRows,
    exportGradingCSV,
  };

  return <GradingContext.Provider value={value}>{children}</GradingContext.Provider>;
}
