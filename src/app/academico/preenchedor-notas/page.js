'use client';

import { useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { CardHeader } from '@/components/ui/CardHeader';
import { ActionCard } from '@/components/ui/ActionCard';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { generatePreenchimentoNotasScript } from '@/scripts/academico-scripts';

export default function PreenchedorNotasAcademicoPage() {
  const [csvContent, setCsvContent] = useState('');
  const [generatedScript, setGeneratedScript] = useState('');
  const [error, setError] = useState('');

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      setCsvContent(event.target.result);
      generateScript(event.target.result);
    };
    reader.readAsText(file, 'utf-8');
  };

  const generateScript = (csvText) => {
    try {
      const lines = csvText.split('\n').filter(line => line.trim() !== '');
      if (lines.length < 2) {
        throw new Error('O CSV parece estar vazio ou não tem dados suficientes.');
      }

      // Assume format: Name;Grade
      // Skip header
      const dataRows = lines.slice(1);
      
      const gradesData = {};
      dataRows.forEach(row => {
        const cols = row.split(';');
        if (cols.length >= 2) {
          const name = cols[0].trim().toUpperCase();
          const grade = cols[1].trim().replace(',', '.'); // Ensure dot notation for numbers
          if (name && grade !== '') {
            gradesData[name] = grade;
          }
        }
      });

      if (Object.keys(gradesData).length === 0) {
        throw new Error('Nenhum dado válido (Nome;Nota) foi encontrado no CSV.');
      }

      const script = generatePreenchimentoNotasScript(gradesData);
      setGeneratedScript(script);
      setError('');
    } catch (err) {
      setError(err.message);
      setGeneratedScript('');
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(generatedScript);
    alert('Script copiado para a área de transferência!');
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PageHeader 
        title="Preenchedor de Notas" 
        description="Gere o script para lançar as notas de uma avaliação no sistema acadêmico."
      />

      <div className="flex-1 p-6 max-w-4xl mx-auto w-full space-y-8">
        <Card>
          <CardHeader icon="1️⃣" title="Enviar Planilha (CSV)" subtitle="O arquivo CSV deve conter na primeira coluna o nome do aluno e na segunda coluna a nota da atividade." />
          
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

          {error && (
            <div className="mt-4 p-4 text-sm text-red-800 rounded-lg bg-red-50 dark:bg-red-900/20 dark:text-red-400 border border-red-200 dark:border-red-800/50 flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              <span>{error}</span>
            </div>
          )}
        </Card>

        {generatedScript && (
          <Card>
            <CardHeader icon="2️⃣" title="Executar Script" />
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <ActionCard 
                icon="💻"
                title="Copiar Código"
                description="Clique para copiar o script gerado"
                color="indigo"
                onClick={copyToClipboard}
              />

              <div className="bg-slate-50 dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-700">
                <h3 className="text-sm font-semibold mb-3 text-slate-800 dark:text-slate-200">Como usar:</h3>
                <ol className="text-sm text-slate-600 dark:text-slate-400 space-y-2 list-decimal list-inside">
                  <li>Clique no botão para copiar o script.</li>
                  <li>Abra a tela de notas da disciplina no <strong>sistema acadêmico</strong>.</li>
                  <li>Abra o Console do navegador (aperte <strong>F12</strong> e vá na aba Console).</li>
                  <li>Cole o código (Ctrl+V) e aperte Enter.</li>
                  <li>Siga as instruções na tela que irá aparecer no sistema.</li>
                </ol>
              </div>
            </div>

            <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700">
              <CodeBlock code={generatedScript} title="Ver código completo do script" />
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
