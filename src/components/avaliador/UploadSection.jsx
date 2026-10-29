'use client';

import { useRef } from 'react';
import { useApp } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { isAIAvailable, AI_MODEL_LABEL } from '@/utils/aiClient';
import { FILE_TYPES } from '@/utils/fileHandlers';
import { ActionCard } from '@/components/ui/ActionCard';
import { Card } from '@/components/ui/Card';

export default function UploadSection() {
  const {
    gabaritoHTML, gabaritoCSS, gabaritoJS, gabaritoName,
    loadGabarito, applyGabaritoFile,
    loadStudentFolder, processFiles,
    isProcessing, progress, aiEnabled,
    evalTypes, toggleEvalType,
    useGabarito
  } = useApp();
  const toast = useToast();

  const gabaritoRef = useRef(null);
  const folderRef = useRef(null);

  const handleGabaritoClick = async () => {
    const result = await loadGabarito();
    if (result === 'fallback') {
      gabaritoRef.current?.click();
    } else if (result) {
      toast.success(`Gabarito carregado: ${result}`);
    }
  };

  const handleGabaritoFallback = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await applyGabaritoFile(file);
      toast.success(`Gabarito: ${file.name}`);
    }
  };

  const handleFolderClick = async () => {
    const result = await loadStudentFolder();
    if (result === 'fallback') {
      folderRef.current?.click();
    } else if (result && result.length > 0) {
      toast.info(`${result.length} arquivo(s) encontrado(s). Processando...`);
      await processFiles(result);
      toast.success('Análise concluída!');
    } else if (result && result.length === 0) {
      toast.warning('Nenhum arquivo HTML/CSS/JS encontrado na pasta.');
    }
  };

  const handleFolderFallback = async (e) => {
    if (e.target.files?.length) {
      toast.info('Processando arquivos...');
      await processFiles(e.target.files);
      toast.success('Análise concluída!');
    }
  };

  const gabReady = !useGabarito || !!(gabaritoHTML || gabaritoCSS || gabaritoJS);
  const apiKeyOk = isAIAvailable();

  const gabTypes = [];
  if (gabaritoHTML) gabTypes.push('HTML');
  if (gabaritoCSS) gabTypes.push('CSS');
  if (gabaritoJS) gabTypes.push('JS');

  return (
    <Card>
      <div className={`grid grid-cols-1 md:grid-cols-${useGabarito ? '2' : '1'} gap-6`}>
        {/* Gabarito Card */}
        {useGabarito && (
          <ActionCard
            icon="📄"
            title="Gabarito"
            description={
              (gabaritoHTML || gabaritoCSS || gabaritoJS)
                ? `✓ ${gabaritoName} — ${gabTypes.join(' + ')}`
                : "Selecione o arquivo de referência"
            }
            color="indigo"
            onClick={handleGabaritoClick}
          />
        )}
        
        {/* Pasta dos Alunos Card */}
        <ActionCard
          icon="📂"
          title="Pasta dos Alunos"
          description="Selecione a pasta com os arquivos dos alunos"
          color="emerald"
          onClick={handleFolderClick}
          disabled={!gabReady}
        />

        <input ref={gabaritoRef} type="file" accept=".html,.htm" className="hidden" onChange={handleGabaritoFallback} />
        <input ref={folderRef} type="file" accept=".html,.htm,.css,.js" multiple webkitdirectory="" className="hidden" onChange={handleFolderFallback} />
      </div>

      <div className="space-y-4 mt-6">
        {/* Eval type checkboxes */}
        {gabReady && (
          <div className="flex items-center gap-4 px-4 py-3 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Avaliar:</span>
            {Object.entries(FILE_TYPES).map(([key, info]) => (
              <label key={key} className="flex items-center cursor-pointer gap-2">
                <input
                  type="checkbox"
                  className="w-4 h-4 text-indigo-600 bg-white border-slate-300 rounded focus:ring-indigo-500"
                  checked={evalTypes[key]}
                  onChange={() => toggleEvalType(key)}
                />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{info.label}</span>
              </label>
            ))}
          </div>
        )}

        {/* AI Status */}
        {aiEnabled && (
          <div className={`p-3 text-sm rounded-lg flex items-center gap-2 border ${
            apiKeyOk 
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800' 
              : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800'
          }`}>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              {apiKeyOk ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              )}
            </svg>
            <span>{apiKeyOk ? `IA ativa — ${AI_MODEL_LABEL} conectado` : 'Configure OMNIROUTE_API_KEY no .env.local e reinicie o servidor'}</span>
          </div>
        )}

        {/* Progress */}
        {isProcessing && (
          <div className="flex flex-col gap-2 mt-4">
            <div className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
              <span>{progress.text}</span>
              <span>{progress.current} / {progress.total}</span>
            </div>
            <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2">
              <div 
                className="bg-indigo-600 h-2 rounded-full transition-all duration-300" 
                style={{ width: `${progress.total ? (progress.current / progress.total) * 100 : 0}%` }}
              ></div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
