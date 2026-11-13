'use client';

import { useState, useCallback, useMemo } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { useToast } from '@/contexts/ToastContext';
import { Card } from '@/components/ui/Card';
import { CardHeader } from '@/components/ui/CardHeader';
import { ActionCard } from '@/components/ui/ActionCard';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { COLLECTOR_SCRIPT } from '@/scripts/moodle-scripts';

function normalizeText(text) {
  if (!text) return '';
  return text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export default function ColetorNotasPage() {
  const toast = useToast();

  const [grades, setGrades] = useState(null); // { headers: [], data: [][] }
  const [pasteValue, setPasteValue] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortCol, setSortCol] = useState(null);
  const [sortDir, setSortDir] = useState('asc');

  const bookmarkletUrl = useMemo(() => {
    const minified = COLLECTOR_SCRIPT.replace(/\/\/.*$/gm, '').replace(/\s+/g, ' ').trim();
    return 'javascript:' + encodeURIComponent(minified);
  }, []);

  const copyScript = useCallback(() => {
    navigator.clipboard.writeText(COLLECTOR_SCRIPT).then(() => {
      toast.success('Script copiado!');
    }).catch(() => {
      toast.error('Erro ao copiar.');
    });
  }, [toast]);

  const handlePaste = useCallback((text) => {
    const value = text || pasteValue;
    if (!value.trim()) return;

    try {
      const parsed = JSON.parse(value);
      if (parsed.headers && parsed.data) {
        setGrades(parsed);
        setPasteValue('');
        toast.success(`${parsed.data.length} alunos importados com sucesso!`);
        return;
      }
    } catch {
      // Not JSON, try parsing as CSV/TSV
    }

    const lines = value.trim().split('\n');
    if (lines.length >= 2) {
      const separator = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
      const headers = lines[0].split(separator).map(h => h.trim());
      const data = [];
      for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        const cols = lines[i].split(separator).map(c => c.trim());
        data.push(cols);
      }
      setGrades({ headers, data });
      setPasteValue('');
      toast.success(`${data.length} alunos importados via texto!`);
    } else {
      toast.error('Formato inválido. Cole o JSON gerado pelo coletor ou um TSV/CSV válido.');
    }
  }, [pasteValue, toast]);

  const handleSort = (index) => {
    if (sortCol === index) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortCol(index);
      setSortDir('asc');
    }
  };

  const getFilteredAndSortedData = () => {
    if (!grades) return [];
    
    let filtered = grades.data;
    if (searchQuery.trim()) {
      const q = normalizeText(searchQuery);
      filtered = grades.data.filter(row => {
        return row.some(cell => normalizeText(cell).includes(q));
      });
    }

    if (sortCol !== null) {
      filtered = [...filtered].sort((a, b) => {
        const valA = a[sortCol] || '';
        const valB = b[sortCol] || '';
        const numA = parseFloat(valA.replace(',', '.'));
        const numB = parseFloat(valB.replace(',', '.'));
        
        if (!isNaN(numA) && !isNaN(numB)) {
          return sortDir === 'asc' ? numA - numB : numB - numA;
        }
        
        return sortDir === 'asc' 
          ? valA.localeCompare(valB) 
          : valB.localeCompare(valA);
      });
    }

    return filtered;
  };

  const downloadCSV = () => {
    if (!grades) return;
    
    let csv = grades.headers.join(';') + '\n';
    grades.data.forEach(row => {
      const escapedRow = row.map(cell => {
        let text = String(cell ?? '').replace(/"/g, '""');
        return `"${text}"`;
      });
      csv += escapedRow.join(';') + '\n';
    });

    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'notas_moodle.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const clearData = () => {
    if (confirm('Tem certeza que deseja limpar os dados coletados?')) {
      setGrades(null);
      setSortCol(null);
      setSearchQuery('');
    }
  };

  const filteredData = getFilteredAndSortedData();

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PageHeader 
        title="Coletor de Notas (Moodle)" 
        description="Extraia a planilha completa de notas do Moodle e visualize ou exporte."
      />

      <div className="flex-1 p-6 max-w-5xl mx-auto w-full space-y-8">
        {!grades && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <Card>
              <CardHeader icon="1️⃣" title="Instalar Coletor" subtitle="Execute este script no Moodle (Relatório do Avaliador)." />
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
                <ActionCard 
                  icon="⭐"
                  title="Favorito Coletor"
                  description="Arraste para a barra de favoritos"
                  color="blue"
                  href={bookmarkletUrl}
                  isGrab={true}
                />
                
                <ActionCard 
                  icon="💻"
                  title="Script de Console"
                  description="Copiar código (F12)"
                  color="indigo"
                  onClick={copyScript}
                />
              </div>

              <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700">
                <CodeBlock code={COLLECTOR_SCRIPT} title="Ver código completo do script" />
              </div>
            </Card>

            <Card>
              <CardHeader icon="2️⃣" title="Importar Dados" subtitle="Cole os dados copiados pelo script aqui." />
              <div className="space-y-4">
                <textarea
                  className="w-full h-40 p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 font-mono text-sm resize-none"
                  placeholder='Cole os dados aqui (JSON, CSV ou texto copiado)...'
                  value={pasteValue}
                  onChange={e => setPasteValue(e.target.value)}
                />
                <button
                  onClick={() => handlePaste()}
                  disabled={!pasteValue.trim()}
                  className="w-full px-6 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg>
                  Processar Dados
                </button>
              </div>
            </Card>
          </div>
        )}

        {grades && (
          <Card className="flex flex-col h-[calc(100vh-160px)]">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
              <div>
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <span>📊</span> Planilha de Notas
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {grades.data.length} alunos importados {grades.timestamp && ` em ${new Date(grades.timestamp).toLocaleString()}`}
                </p>
              </div>
              
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder="Pesquisar aluno..."
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm w-48"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
                <button onClick={downloadCSV} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  Exportar CSV
                </button>
                <button onClick={clearData} className="px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                  Limpar
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              <table className="w-full text-sm text-left whitespace-nowrap">
                <thead className="text-xs text-slate-700 dark:text-slate-300 uppercase bg-slate-50 dark:bg-slate-800 sticky top-0 z-10 shadow-sm">
                  <tr>
                    <th className="px-4 py-3 font-medium text-slate-400">#</th>
                    {grades.headers.map((header, idx) => (
                      <th 
                        key={idx} 
                        className="px-4 py-3 font-medium cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                        onClick={() => handleSort(idx)}
                      >
                        <div className="flex items-center gap-1">
                          {header}
                          {sortCol === idx && (
                            <span className="text-indigo-500">
                              {sortDir === 'asc' ? '↑' : '↓'}
                            </span>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {filteredData.length === 0 ? (
                    <tr>
                      <td colSpan={grades.headers.length + 1} className="px-4 py-8 text-center text-slate-500">
                        Nenhum resultado encontrado.
                      </td>
                    </tr>
                  ) : (
                    filteredData.map((row, rowIdx) => (
                      <tr key={rowIdx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group">
                        <td className="px-4 py-2 text-slate-400">{rowIdx + 1}</td>
                        {row.map((cell, cellIdx) => (
                          <td 
                            key={cellIdx} 
                            className={`px-4 py-2 ${cellIdx === 0 ? 'font-medium text-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
