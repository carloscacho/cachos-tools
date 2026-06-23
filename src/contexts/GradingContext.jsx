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
      [name]: { ...(prev[name] || { nota: '', comentario: '', plagio: false }), comentario },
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

  const exportGradingCSV = useCallback((students) => {
    const sortedStudents = [...students].sort((a, b) => a.name.localeCompare(b.name));
    const header = 'nome;nota;comentario;plagio';
    const rows = sortedStudents.map(s => {
      const g = gradings[s.name] || { nota: '', comentario: '', plagio: false };
      let nota = g.nota !== '' ? g.nota : '';
      let comentario = String(g.comentario || '').replace(/;/g, ',').replace(/\n/g, ' ');
      let plagio = g.plagio ? 'sim' : 'não';

      if (s.isEmpty && nota === '') {
        nota = '20';
        comentario = 'era para enviar o codigo';
        plagio = 'não';
      }

      return `${s.name};${nota};${comentario};${plagio}`;
    });

    const csv = [header, ...rows].join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `notas_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [gradings]);

  const value = {
    gradings,
    getGrading,
    setGrade,
    setComment,
    confirmPlagiarism,
    exportGradingCSV,
  };

  return <GradingContext.Provider value={value}>{children}</GradingContext.Provider>;
}
