'use client';

import { useRef, useEffect } from 'react';

const colorMaps = {
  indigo: {
    border: 'border-indigo-300 dark:border-indigo-700',
    hoverBorder: 'hover:border-indigo-500 dark:hover:border-indigo-500',
    hoverBg: 'hover:bg-indigo-50 dark:hover:bg-indigo-900/20',
  },
  blue: {
    border: 'border-blue-300 dark:border-blue-700',
    hoverBorder: 'hover:border-blue-500 dark:hover:border-blue-500',
    hoverBg: 'hover:bg-blue-50 dark:hover:bg-blue-900/20',
  },
  emerald: {
    border: 'border-emerald-300 dark:border-emerald-700',
    hoverBorder: 'hover:border-emerald-500 dark:hover:border-emerald-500',
    hoverBg: 'hover:bg-emerald-50 dark:hover:bg-emerald-900/20',
  },
  amber: {
    border: 'border-amber-300 dark:border-amber-700',
    hoverBorder: 'hover:border-amber-500 dark:hover:border-amber-500',
    hoverBg: 'hover:bg-amber-50 dark:hover:bg-amber-900/20',
  },
};

/**
 * Componente que renderiza um link de bookmarklet (javascript: URL).
 * Usa ref + DOM direto para contornar o bloqueio do React a URLs javascript:.
 * `compact` renderiza um botão pequeno (para usar dentro de outros cards).
 */
export function BookmarkletLink({ bookmarkletUrl, icon, title, description, color = 'indigo', disabled = false, compact = false }) {
  const linkRef = useRef(null);

  useEffect(() => {
    if (!linkRef.current) return;
    if (bookmarkletUrl && !disabled) linkRef.current.setAttribute('href', bookmarkletUrl);
    else linkRef.current.setAttribute('href', '#');
  }, [bookmarkletUrl, disabled]);

  const c = colorMaps[color] || colorMaps.indigo;

  if (compact) {
    return (
      <a
        ref={linkRef}
        href="#"
        onClick={(e) => e.preventDefault()}
        title="Arraste para a barra de favoritos"
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 border-2 border-dashed rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors ${disabled ? 'opacity-50 cursor-not-allowed border-slate-300 dark:border-slate-700' : `cursor-grab ${c.border} ${c.hoverBorder} ${c.hoverBg}`}`}
      >
        <span>{icon}</span>{title}
      </a>
    );
  }

  return (
    <a
      ref={linkRef}
      href="#"
      onClick={(e) => e.preventDefault()}
      title={disabled ? undefined : 'Arraste para a barra de favoritos'}
      className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl transition-colors ${disabled ? 'opacity-50 cursor-not-allowed border-slate-300 dark:border-slate-700' : `cursor-grab ${c.border} ${c.hoverBorder} ${c.hoverBg}`}`}
    >
      <div className="text-4xl mb-2">{icon}</div>
      <div className="font-semibold text-slate-800 dark:text-slate-100">{title}</div>
      <div className="text-xs text-slate-500 mt-2 text-center">{description}</div>
    </a>
  );
}
