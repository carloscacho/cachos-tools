'use client';

import { useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { CardHeader } from '@/components/ui/CardHeader';

export default function ColetorPlanoPage() {
  const [htmlContent, setHtmlContent] = useState('');
  const [error, setError] = useState(null);

  const handleGenerateCSV = () => {
    setError(null);
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlContent, 'text/html');

      const ths = Array.from(doc.querySelectorAll('th'));
      const targetTh = ths.find(th => th.textContent.includes('DETALHAMENTO DA PROPOSTA DE TRABALHO'));

      if (!targetTh) {
        throw new Error('Tabela "DETALHAMENTO DA PROPOSTA DE TRABALHO" não encontrada no HTML fornecido.');
      }

      const tr = targetTh.closest('tr');
      const nextTr = tr.nextElementSibling;
      
      if (!nextTr) {
        throw new Error('Não foi possível encontrar a linha com os conteúdos do plano de ensino.');
      }

      const innerTable = nextTr.querySelector('table');
      if (!innerTable) {
        throw new Error('Tabela interna de conteúdos não encontrada.');
      }

      const rows = innerTable.querySelectorAll('tbody tr');
      if (rows.length === 0) {
        throw new Error('Nenhuma linha de conteúdo encontrada na tabela interna.');
      }

      let csvContent = 'Mês;Período em dias;Nº aulas;Observações;Conteúdo a ser desenvolvido;Metodologia\n';

      rows.forEach(row => {
        const cols = row.querySelectorAll('td');
        if (cols.length >= 5) {
          const rowData = Array.from(cols).map(col => {
            let text = col.textContent.trim().replace(/\r?\n|\r/g, ' ');
            text = text.replace(/;/g, ',');
            return text;
          });
          csvContent += rowData.join(';') + '\n';
        }
      });

      const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' }); 
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'plano_ensino.csv');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PageHeader 
        title="Coletor de Plano de Ensino" 
        description="Cole o HTML da página do Plano de Ensino para extrair e gerar um arquivo CSV."
      />

      <div className="flex-1 p-6 max-w-4xl mx-auto w-full space-y-8">
        <Card>
          <CardHeader 
            icon="📄" 
            title="Código HTML do Plano de Ensino" 
            subtitle="Copie o código HTML da tabela 'DETALHAMENTO DA PROPOSTA DE TRABALHO' e cole abaixo." 
          />
          
          <div className="mt-4">
            <textarea
              className="w-full h-64 p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-mono text-sm resize-none"
              placeholder="<tr>\n  <th>DETALHAMENTO DA PROPOSTA DE TRABALHO</th>\n..."
              value={htmlContent}
              onChange={(e) => setHtmlContent(e.target.value)}
            />
          </div>

          {error && (
            <div className="mt-4 p-4 text-sm text-red-800 rounded-lg bg-red-50 dark:bg-red-900/20 dark:text-red-400 border border-red-200 dark:border-red-800/50 flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              <span>{error}</span>
            </div>
          )}

          <div className="mt-6 flex justify-end">
            <button 
              className="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              onClick={handleGenerateCSV}
              disabled={!htmlContent.trim()}
            >
              Gerar CSV
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
