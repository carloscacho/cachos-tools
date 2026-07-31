import React from 'react';

const colorMaps = {
  blue: {
    border: 'border-blue-300 dark:border-blue-700',
    hoverBorder: 'hover:border-blue-500 dark:hover:border-blue-500',
    hoverBg: 'hover:bg-blue-50 dark:hover:bg-blue-900/20'
  },
  indigo: {
    border: 'border-indigo-300 dark:border-indigo-700',
    hoverBorder: 'hover:border-indigo-500 dark:hover:border-indigo-500',
    hoverBg: 'hover:bg-indigo-50 dark:hover:bg-indigo-900/20'
  },
  rose: {
    border: 'border-rose-300 dark:border-rose-700',
    hoverBorder: 'hover:border-rose-500 dark:hover:border-rose-500',
    hoverBg: 'hover:bg-rose-50 dark:hover:bg-rose-900/20'
  },
  emerald: {
    border: 'border-emerald-300 dark:border-emerald-700',
    hoverBorder: 'hover:border-emerald-500 dark:hover:border-emerald-500',
    hoverBg: 'hover:bg-emerald-50 dark:hover:bg-emerald-900/20'
  }
};

export function ActionCard({ icon, title, description, href, onClick, color = 'blue', disabled = false, isGrab = false }) {
  const isLink = !!href;
  const c = colorMaps[color] || colorMaps.blue;
  
  const baseClasses = `flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl transition-colors ${
    !disabled
      ? `${c.border} ${c.hoverBorder} ${c.hoverBg} ${isGrab ? 'cursor-grab' : 'cursor-pointer'}`
      : 'border-slate-300 dark:border-slate-700 opacity-50 cursor-not-allowed'
  }`;

  const content = (
    <>
      <div className="text-4xl mb-2">{icon}</div>
      <div className="font-semibold text-slate-800 dark:text-slate-100">{title}</div>
      <div className="text-xs text-slate-500 mt-2 text-center">{description}</div>
    </>
  );

  if (isLink) {
    return (
      <a 
        href={href}
        onClick={(e) => {
          if (disabled) e.preventDefault();
          if (onClick) onClick(e);
        }}
        className={baseClasses}
      >
        {content}
      </a>
    );
  }

  return (
    <button 
      onClick={onClick}
      disabled={disabled}
      className={baseClasses}
    >
      {content}
    </button>
  );
}
