'use client';

import { useState, useMemo } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { CardHeader } from '@/components/ui/CardHeader';
import { BookmarkletLink } from '@/components/ui/BookmarkletLink';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { generateDiarioBookmarkletUrl, generateDiarioScript } from '@/scripts/academico-scripts';

export default function PreenchedorDiarioPage() {
  const [csvContent, setCsvContent] = useState('');
  const [planData, setPlanData] = useState(null);
  const [error, setError] = useState('');
  const [autoSave, setAutoSave] = useState(true);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const csvText = event.target.result;
      setCsvContent(csvText);
      parseCsv(csvText);
    };
    reader.readAsText(file, 'utf-8');
  };

  const parseCsv = (csvText) => {
    try {
      const lines = csvText.split('\n').filter(line => line.trim() !== '');
      if (lines.length < 2) {
        throw new Error('O CSV parece estar vazio ou não tem dados suficientes.');
      }

      const dataRows = lines.slice(1);
      
      const data = dataRows.map(row => {
        const cols = row.split(';');
        return {
          numAulas: parseInt(cols[2] || '0', 10),
          conteudo: cols[4] || ''
        };
      }).filter(item => !isNaN(item.numAulas) && item.numAulas > 0);

      if (data.length === 0) {
        throw new Error('Nenhum dado válido foi encontrado no CSV.');
      }

      setPlanData(data);
      setError('');
    } catch (err) {
      setError(err.message);
      setPlanData(null);
    }
  };

  const bookmarkletUrl = useMemo(() => {
    if (!planData) return '';
    return generateDiarioBookmarkletUrl(planData, autoSave);
  }, [planData, autoSave]);

  const readableScript = useMemo(() => {
    if (!planData) return '';
    return generateDiarioScript(planData, autoSave);
  }, [planData, autoSave]);

  const toggleAutoSave = () => {
    setAutoSave(prev => !prev);
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PageHeader 
        title="Preenchedor de Diário" 
        description="Gere o script para preencher o diário no sistema acadêmico automaticamente."
      />

      <div className="flex-1 p-6 max-w-4xl mx-auto w-full space-y-8">
        <Card>
          <CardHeader icon="1️⃣" title="Importar Plano de Ensino" subtitle="Selecione o arquivo CSV gerado na ferramenta 'Coletor de Plano de Ensino'." />
          
          <div className="mt-4">
            <input 
              type="file" 
              accept=".csv" 
              className="block w-full text-sm text-slate-500 dark:text-slate-400
                file:mr-4 file:py-2 file:px-4
                file:rounded-full file:border-0
                file:text-sm file:font-semibold
                file:bg-indigo-50 file:text-indigo-700
                dark:file:bg-indigo-900/30 dark:file:text-indigo-400
                hover:file:bg-indigo-100 dark:hover:file:bg-indigo-900/50
                cursor-pointer border border-slate-200 dark:border-slate-700 rounded-lg p-2" 
              onChange={handleFileUpload}
            />
          </div>

          <div className="mt-6 flex items-start gap-3">
            <div className="flex items-center h-5">
              <input 
                id="autoSave"
                type="checkbox" 
                className="w-4 h-4 text-indigo-600 bg-slate-100 border-slate-300 rounded focus:ring-indigo-500 dark:focus:ring-indigo-600 dark:ring-offset-slate-800 focus:ring-2 dark:bg-slate-700 dark:border-slate-600 cursor-pointer" 
                checked={autoSave} 
                onChange={toggleAutoSave} 
              />
            </div>
            <label htmlFor="autoSave" className="text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              Salvar automaticamente 
              <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1 font-normal">
                (Desmarque para preencher sem salvar — você precisará clicar em "Salvar conteúdo" manualmente em cada aula).
              </span>
            </label>
          </div>

          {error && (
            <div className="mt-4 p-4 text-sm text-red-800 rounded-lg bg-red-50 dark:bg-red-900/20 dark:text-red-400 border border-red-200 dark:border-red-800/50 flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              <span>{error}</span>
            </div>
          )}
        </Card>

        {planData && (
          <Card>
            <CardHeader icon="2️⃣" title="Usar o Bookmarklet" />
            
            <div className="mt-4 p-4 text-sm text-amber-800 rounded-lg bg-amber-50 dark:bg-amber-900/20 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50 mb-6">
              <div className="flex gap-3">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg>
                <div>
                  <p className="font-semibold">⚠️ Não use o Console (F12)!</p>
                  <p className="mt-1 opacity-90">O sistema acadêmico do IFMS detecta o DevTools aberto e bloqueia saves com erro 403. Use o bookmarklet abaixo arrastando para a barra de favoritos.</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <BookmarkletLink 
                bookmarkletUrl={bookmarkletUrl}
                icon="⭐"
                title="Preencher Diário"
                description="Arraste para a barra de favoritos"
                color="indigo"
              />

              <div className="bg-slate-50 dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-700">
                <h3 className="text-sm font-semibold mb-3 text-slate-800 dark:text-slate-200">Como usar:</h3>
                <ol className="text-sm text-slate-600 dark:text-slate-400 space-y-2 list-decimal list-inside">
                  <li>Arraste o botão ao lado para a barra de favoritos.</li>
                  <li>Abra a página do <strong>diário</strong> no sistema acadêmico.</li>
                  <li><strong>Feche o DevTools</strong> (F12) se estiver aberto.</li>
                  <li>Clique no favorito na sua barra.</li>
                  <li>Aguarde o preenchimento automático finalizar.</li>
                </ol>
              </div>
            </div>

            <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700">
              <CodeBlock code={readableScript} title="Ver código completo do script" />
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
