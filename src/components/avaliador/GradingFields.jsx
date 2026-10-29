'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useGrading } from '@/contexts/GradingContext';

const FOCUS_RING = {
  indigo: 'focus:ring-indigo-500',
  fuchsia: 'focus:ring-fuchsia-500',
  violet: 'focus:ring-violet-500',
};

/**
 * Estado local + debounce de um campo de avaliação.
 * - Digitar só re-renderiza este campo (não o modal inteiro).
 * - Mudanças externas (confirmar plágio, "usar nota" da IA) são aplicadas
 *   apenas quando não há edição pendente, para não sobrescrever o que está sendo digitado.
 * - Edições pendentes são salvas ao desmontar (troca de aluno / fechar modal).
 */
function useDebouncedField(storedValue, commit, delay) {
  const [value, setValue] = useState(storedValue);
  const timerRef = useRef(null);
  const pendingRef = useRef(null);

  useEffect(() => {
    if (!timerRef.current) setValue(storedValue);
  }, [storedValue]);

  useEffect(() => () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      commit(pendingRef.current);
    }
  }, [commit]);

  const onChange = useCallback((val) => {
    setValue(val);
    pendingRef.current = val;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      commit(val);
    }, delay);
  }, [commit, delay]);

  const setNow = useCallback((val) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    setValue(val);
    commit(val);
  }, [commit]);

  return { value, onChange, setNow };
}

/**
 * Campos de nota / comentário / dupla usados nos modais dos avaliadores.
 * Use com key={studentName} para reiniciar o estado ao trocar de aluno.
 */
export default function GradingFields({ studentName, accent = 'violet', wrongFormatMessage }) {
  const { getGrading, setGrade, setComment, setDupla, allowPairs } = useGrading();
  const g = getGrading(studentName);
  const ring = FOCUS_RING[accent] || FOCUS_RING.violet;

  const commitNota = useCallback((val) => setGrade(studentName, val === '' ? '' : Number(val)), [setGrade, studentName]);
  const commitComentario = useCallback((val) => setComment(studentName, val), [setComment, studentName]);
  const commitDupla = useCallback((val) => setDupla(studentName, val), [setDupla, studentName]);

  const nota = useDebouncedField(g.nota !== '' ? String(g.nota) : '', commitNota, 600);
  const comentario = useDebouncedField(g.comentario || '', commitComentario, 800);
  const dupla = useDebouncedField(g.dupla || '', commitDupla, 800);

  const handleNotaChange = (val) => {
    // Allow empty or numbers 0-100
    if (val === '' || (/^\d{0,3}$/.test(val) && Number(val) <= 100)) nota.onChange(val);
  };

  return (
    <>
      {wrongFormatMessage && (
        <button
          className="px-3 py-1.5 border border-rose-500 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white rounded-lg text-xs font-bold transition-colors"
          onClick={() => {
            nota.setNow('20');
            comentario.setNow(wrongFormatMessage);
          }}
          title="Dar nota 20 por envio incorreto"
        >
          Formato Incorreto
        </button>
      )}
      <div className="flex flex-col gap-1">
        <label className="text-[0.65rem] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Nota (0-100)</label>
        <input
          type="number"
          min="0"
          max="100"
          className={`px-2 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-2 ${ring} outline-none w-20 text-center font-bold text-base tabular-nums text-slate-800 dark:text-slate-200`}
          placeholder="—"
          value={nota.value}
          onChange={e => handleNotaChange(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-[0.65rem] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Comentário</label>
        <input
          type="text"
          className={`px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-2 ${ring} outline-none w-64 text-sm text-slate-800 dark:text-slate-200`}
          placeholder="Observação..."
          value={comentario.value}
          onChange={e => comentario.onChange(e.target.value)}
        />
      </div>
      {allowPairs && (
        <div className="flex flex-col gap-1 border-l border-slate-200 dark:border-slate-800 pl-4 ml-1">
          <label className="text-[0.65rem] font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">Dupla</label>
          <input
            type="text"
            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-sky-300 dark:border-sky-800/50 rounded-lg focus:ring-2 focus:ring-sky-500 outline-none w-40 text-sm text-slate-800 dark:text-slate-200"
            placeholder="Nome do parceiro..."
            value={dupla.value}
            onChange={e => dupla.onChange(e.target.value)}
          />
        </div>
      )}
    </>
  );
}
