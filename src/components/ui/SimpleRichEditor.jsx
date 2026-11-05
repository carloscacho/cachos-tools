'use client';

import { useRef, useEffect } from 'react';

const TOOLS = [
  { cmd: 'bold', label: 'B', title: 'Negrito', className: 'font-bold' },
  { cmd: 'italic', label: 'I', title: 'Itálico', className: 'italic' },
  { cmd: 'underline', label: 'U', title: 'Sublinhado', className: 'underline' },
  { sep: true },
  { cmd: 'formatBlock', arg: 'h4', label: 'Subtítulo', title: 'Subtítulo' },
  { cmd: 'formatBlock', arg: 'p', label: 'Parágrafo', title: 'Texto normal' },
  { sep: true },
  { cmd: 'insertUnorderedList', label: '• Lista', title: 'Lista com marcadores' },
  { cmd: 'insertOrderedList', label: '1. Lista', title: 'Lista numerada' },
  { cmd: 'link', label: '🔗 Link', title: 'Inserir link' },
  { sep: true },
  { cmd: 'removeFormat', label: 'Limpar', title: 'Remover formatação' },
];

/** Estilos para listas/títulos/links dentro do editor e do preview (o preflight do Tailwind os remove). */
export const RICH_CONTENT_CLASSES = '[&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_h4]:text-lg [&_h4]:font-bold [&_h4]:mt-3 [&_h4]:mb-1 [&_p]:my-1 [&_a]:text-blue-600 [&_a]:underline';

/**
 * Editor de texto simples (contentEditable) que devolve HTML.
 * Colar sempre entra como texto puro, para não trazer estilos de outros sites.
 */
export function SimpleRichEditor({ value, onChange, placeholder = 'Escreva aqui...' }) {
  const ref = useRef(null);

  // Só reescreve o DOM quando o valor externo difere (ex.: limpar), preservando o cursor ao digitar
  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value) {
      ref.current.innerHTML = value || '';
    }
  }, [value]);

  const emit = () => {
    const el = ref.current;
    if (!el) return;
    el.querySelectorAll('a').forEach(a => {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener');
    });
    onChange(el.textContent.trim() ? el.innerHTML : '');
  };

  const run = (tool) => {
    ref.current?.focus();
    if (tool.cmd === 'link') {
      const url = window.prompt('Endereço do link:', 'https://');
      if (!url || url === 'https://') return;
      document.execCommand('createLink', false, url);
    } else {
      document.execCommand(tool.cmd, false, tool.arg);
    }
    emit();
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
  };

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-1 p-1.5 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
        {TOOLS.map((tool, i) => tool.sep ? (
          <span key={i} className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />
        ) : (
          <button
            key={i}
            type="button"
            title={tool.title}
            onMouseDown={(e) => { e.preventDefault(); run(tool); }}
            className={`px-2 py-1 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 ${tool.className || ''}`}
          >
            {tool.label}
          </button>
        ))}
      </div>
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        onInput={emit}
        onBlur={emit}
        onPaste={handlePaste}
        data-placeholder={placeholder}
        className={`min-h-40 max-h-96 overflow-y-auto p-3 text-sm text-slate-800 dark:text-slate-200 outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 ${RICH_CONTENT_CLASSES}`}
      />
    </div>
  );
}
