'use client';

import { useState, useMemo } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { CardHeader } from '@/components/ui/CardHeader';
import { BookmarkletLink } from '@/components/ui/BookmarkletLink';
import { CodeBlock } from '@/components/ui/CodeBlock';
import {
  generatePreenchimentoAvaliacoesBookmarkletUrl,
  generatePreenchimentoAvaliacoesScript,
} from '@/scripts/academico-scripts';

const ETAPA_LABELS = {
  '176': 'Parcial 1',
  '179': 'Recuperação 1',
  '177': 'Parcial 2',
  '178': 'Recuperação 2',
};

const TIPO_LABELS = {
  '2': 'Trabalhos',
  '3': 'Seminários',
  '4': 'Outros',
  '15': 'Auto Avaliação',
  '16': 'Prova Escrita',
  '17': 'Prova Oral',
  '18': 'Prova Prática',
  '19': 'Relatório',
  '20': 'Produção de Texto',
  '21': 'Lista de Exercícios',
  '22': 'Atividade Prática',
  '23': 'Projeto',
  '24': 'Portifólio',
};

export default function PreenchedorAvaliacoesPage() {
  const [avaliacoes, setAvaliacoes] = useState([]);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      parseCsv(event.target.result);
    };
    reader.readAsText(file, 'utf-8');
  };

  const parseCsv = (csvText) => {
    try {
      const lines = csvText.split('\n').filter(line => line.trim() !== '');
      if (lines.length < 2) {
        throw new Error('O CSV parece estar vazio ou não tem dados suficientes.');
      }

      // Skip header
      const dataRows = lines.slice(1);
      const parsed = [];

      dataRows.forEach((row, idx) => {
        const cols = row.split(';');
        if (cols.length < 7) {
          console.warn(`Linha ${idx + 2} ignorada: colunas insuficientes`);
          return;
        }

        parsed.push({
          classe_id: cols[0].trim(),
          descricao: cols[1].trim(),
          etapa_avaliacao_id: cols[2].trim(),
          tipo_avaliacao_id: cols[3].trim(),
          data_avaliacao: cols[4].trim(),
          valor: cols[5].trim(),
          metodo_calculo: cols[6].trim(),
          peso: cols[7]?.trim() || '',
        });
      });

      if (parsed.length === 0) {
        throw new Error('Nenhuma avaliação válida encontrada no CSV.');
      }

      setAvaliacoes(parsed);
      setError('');
    } catch (err) {
      setError(err.message);
      setAvaliacoes([]);
    }
  };

  const bookmarkletUrl = useMemo(() => {
    if (avaliacoes.length === 0) return '';
    return generatePreenchimentoAvaliacoesBookmarkletUrl(avaliacoes);
  }, [avaliacoes]);

  const readableScript = useMemo(() => {
    if (avaliacoes.length === 0) return '';
    return generatePreenchimentoAvaliacoesScript(avaliacoes);
  }, [avaliacoes]);

  // Group by classe_id for summary
  const summary = useMemo(() => {
    const byClasse = {};
    avaliacoes.forEach(a => {
      if (!byClasse[a.classe_id]) byClasse[a.classe_id] = 0;
      byClasse[a.classe_id]++;
    });
    return byClasse;
  }, [avaliacoes]);

  const turmasCount = Object.keys(summary).length;

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PageHeader
        title="Preenchedor de Avaliações"
        description="Importe o CSV gerado pelo Gerador e cadastre as avaliações automaticamente no sistema acadêmico."
      />

      <div className="flex-1 p-6 max-w-4xl mx-auto w-full space-y-8">
        {/* Upload CSV */}
        <Card>
          <CardHeader
            icon="1️⃣"
            title="Importar CSV de Avaliações"
            subtitle="Selecione o arquivo CSV gerado pela ferramenta 'Gerador de Avaliações'."
          />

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

          {/* Resumo */}
          {avaliacoes.length > 0 && (
            <div className="mt-6 p-4 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/50 rounded-xl">
              <div className="flex items-center gap-2 mb-3">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-emerald-600 dark:text-emerald-400"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                  {avaliacoes.length} avaliações carregadas para {turmasCount} turma{turmasCount > 1 ? 's' : ''}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {Object.entries(summary).map(([classeId, count]) => (
                  <div key={classeId} className="flex items-center justify-between px-3 py-2 bg-white dark:bg-slate-800 rounded-lg border border-emerald-100 dark:border-emerald-800/30">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Turma {classeId}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                      {count} avaliações
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* Prévia das avaliações */}
        {avaliacoes.length > 0 && (
          <Card>
            <CardHeader
              icon="👁️"
              title="Prévia das Avaliações"
              subtitle="Confira os dados antes de gerar o bookmarklet."
            />

            <div className="mt-4 overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800/80">
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Turma</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Data</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Descrição</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Etapa</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Tipo</th>
                    <th className="px-3 py-2 text-center font-semibold text-slate-600 dark:text-slate-300">Peso</th>
                    <th className="px-3 py-2 text-center font-semibold text-slate-600 dark:text-slate-300">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                  {avaliacoes.map((av, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="px-3 py-2">
                        <span className="px-2 py-0.5 rounded text-xs font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300">
                          {av.classe_id}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300 whitespace-nowrap">{av.data_avaliacao}</td>
                      <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">{av.descricao}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{ETAPA_LABELS[av.etapa_avaliacao_id] || av.etapa_avaliacao_id}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{TIPO_LABELS[av.tipo_avaliacao_id] || av.tipo_avaliacao_id}</td>
                      <td className="px-3 py-2 text-center text-slate-600 dark:text-slate-400">{av.peso || '-'}</td>
                      <td className="px-3 py-2 text-center text-slate-600 dark:text-slate-400">{av.valor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* Bookmarklet */}
        {avaliacoes.length > 0 && (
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
                title="Cadastrar Avaliações"
                description="Arraste para a barra de favoritos"
                color="indigo"
              />

              <div className="bg-slate-50 dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-700">
                <h3 className="text-sm font-semibold mb-3 text-slate-800 dark:text-slate-200">Como usar:</h3>
                <ol className="text-sm text-slate-600 dark:text-slate-400 space-y-2 list-decimal list-inside">
                  <li>Arraste o botão ao lado para a barra de favoritos.</li>
                  <li>Abra a página de <strong>avaliações</strong> de uma turma no sistema acadêmico.</li>
                  <li><strong>Feche o DevTools</strong> (F12) se estiver aberto.</li>
                  <li>Clique no favorito na sua barra.</li>
                  <li>Aguarde o cadastro automático finalizar.</li>
                  <li>Repita para cada turma.</li>
                </ol>
              </div>
            </div>

            <div className="p-4 text-sm text-blue-800 rounded-lg bg-blue-50 dark:bg-blue-900/20 dark:text-blue-400 border border-blue-200 dark:border-blue-800/50 mb-6">
              <div className="flex gap-3">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                <div>
                  <p className="font-semibold">💡 Como funciona:</p>
                  <p className="mt-1 opacity-90">
                    O script detecta automaticamente a turma pela URL da página (classe_id) e cadastra apenas as avaliações daquela turma.
                    Abra a página de cada turma e clique no bookmarklet para cadastrar.
                  </p>
                </div>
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
