'use client';

import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { useCourseSections } from '@/hooks/useCourseSections';
import { parseSectionsPayload } from '@/utils/moodle';
import { BookmarkletLink } from '@/components/ui/BookmarkletLink';
import { SECTION_COLLECTOR_SCRIPT, SECTION_COLLECTOR_BOOKMARKLET } from '@/scripts/moodle-scripts';

const inputClass = 'w-full p-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-slate-800 dark:text-slate-200';

/**
 * Seletor de seção do Moodle pelo nome. As seções vêm do Coletor de Seções
 * (importadas uma vez e compartilhadas entre as ferramentas). Sem seções
 * importadas, mostra um campo numérico.
 */
export function SectionPicker({ value, onChange, label = 'Tópico / Seção de Destino' }) {
  const toast = useToast();
  const { data, sections, save, clear } = useCourseSections();
  const [showImport, setShowImport] = useState(false);
  const [pasted, setPasted] = useState('');

  const hasSections = sections.length > 0;
  const valueInList = sections.some(s => s.number === value);

  const copyCollector = () => {
    navigator.clipboard.writeText(SECTION_COLLECTOR_SCRIPT)
      .then(() => toast.success('Coletor copiado! Cole no console (F12) da página da disciplina.'))
      .catch(() => toast.error('Erro ao copiar.'));
  };

  const handleSave = () => {
    try {
      const payload = parseSectionsPayload(pasted);
      save(payload);
      setPasted('');
      setShowImport(false);
      toast.success(`${payload.sections.length} seções importadas${payload.courseName ? ` de "${payload.courseName}"` : ''}!`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-1 gap-2">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label>
        <button
          type="button"
          onClick={() => setShowImport(v => !v)}
          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
        >
          {hasSections ? '↻ Atualizar seções' : '⇩ Importar seções do Moodle'}
        </button>
      </div>

      {hasSections ? (
        <select
          className={inputClass}
          value={value}
          onChange={(e) => onChange(parseInt(e.target.value, 10) || 0)}
        >
          {!valueInList && <option value={value}>Seção {value}</option>}
          {sections.map(s => (
            <option key={s.number} value={s.number}>
              {s.number} — {s.name}
            </option>
          ))}
        </select>
      ) : (
        <input
          type="number"
          min="0"
          className={inputClass}
          value={value}
          onChange={(e) => onChange(parseInt(e.target.value, 10) || 0)}
        />
      )}

      <p className="text-xs text-slate-500 mt-1">
        {hasSections
          ? <>Seções de {data?.courseName ? <strong>{data.courseName}</strong> : 'uma disciplina'}. Disciplinas com a mesma estrutura usam a mesma numeração.</>
          : '0 = Parte superior do curso (Geral). Importe as seções para escolher pelo nome.'}
      </p>

      {showImport && (
        <div className="mt-3 p-4 rounded-lg border border-blue-200 dark:border-blue-800/50 bg-blue-50/60 dark:bg-blue-900/10 space-y-3 text-sm text-slate-700 dark:text-slate-300">
          <p><strong>1.</strong> No Moodle, abra a página inicial de uma disciplina com as seções que você usa.</p>
          <div>
            <p className="mb-2"><strong>2.</strong> Rode o coletor (ele copia as seções):</p>
            <div className="flex flex-wrap gap-2">
              <BookmarkletLink compact bookmarkletUrl={SECTION_COLLECTOR_BOOKMARKLET} icon="⭐" title="Coletor de Seções" color="blue" />
              <button
                type="button"
                onClick={copyCollector}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
              >
                💻 Copiar script de console
              </button>
            </div>
          </div>
          <div>
            <p className="mb-2"><strong>3.</strong> Cole aqui o que foi copiado:</p>
            <textarea
              className={`${inputClass} h-20 font-mono text-xs resize-none`}
              placeholder='{"type":"cachos-sections", ...}'
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
            />
            <div className="flex justify-between mt-2">
              {hasSections ? (
                <button type="button" onClick={() => { clear(); toast.success('Seções removidas.'); }} className="text-xs text-red-500 hover:underline">
                  Remover seções salvas
                </button>
              ) : <span />}
              <button
                type="button"
                onClick={handleSave}
                disabled={!pasted.trim()}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Salvar seções
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
