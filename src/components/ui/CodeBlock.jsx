'use client';
import React, { useState } from 'react';

export function CodeBlock({ code, title = "Ver script completo", maxHeight = "h-64" }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-3 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        <span>{title}</span>
        <svg 
          className={`w-4 h-4 transform transition-transform ${isOpen ? 'rotate-180' : ''}`} 
          fill="none" viewBox="0 0 24 24" stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      
      {isOpen && (
        <div className="border-t border-slate-200 dark:border-slate-700 p-0">
          <textarea
            className={`w-full p-4 font-mono text-xs bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-200 resize-none outline-none border-none ${maxHeight}`}
            readOnly
            value={code}
          />
        </div>
      )}
    </div>
  );
}
