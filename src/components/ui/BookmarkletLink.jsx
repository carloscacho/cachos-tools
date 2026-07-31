'use client';

import { useRef, useEffect } from 'react';

/**
 * Componente que renderiza um link de bookmarklet (javascript: URL).
 * Usa ref + DOM direto para contornar o bloqueio do React a URLs javascript:.
 */
export function BookmarkletLink({ bookmarkletUrl, icon, title, description, color = 'indigo' }) {
  const linkRef = useRef(null);

  useEffect(() => {
    if (linkRef.current && bookmarkletUrl) {
      linkRef.current.setAttribute('href', bookmarkletUrl);
    }
  }, [bookmarkletUrl]);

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
  };

  const c = colorMaps[color] || colorMaps.indigo;

  return (
    <a
      ref={linkRef}
      href="#"
      onClick={(e) => e.preventDefault()}
      className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl transition-colors cursor-grab ${c.border} ${c.hoverBorder} ${c.hoverBg}`}
    >
      <div className="text-4xl mb-2">{icon}</div>
      <div className="font-semibold text-slate-800 dark:text-slate-100">{title}</div>
      <div className="text-xs text-slate-500 mt-2 text-center">{description}</div>
    </a>
  );
}
