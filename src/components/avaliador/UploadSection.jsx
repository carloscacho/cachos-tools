'use client';

import { useRef } from 'react';
import { useApp } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { isAIAvailable } from '@/utils/geminiAI';
import { FILE_TYPES } from '@/utils/fileHandlers';

export default function UploadSection() {
  const {
    gabaritoHTML, gabaritoCSS, gabaritoJS, gabaritoName,
    loadGabarito, applyGabaritoFile,
    loadStudentFolder, processFiles,
    isProcessing, progress, aiEnabled,
    evalTypes, toggleEvalType,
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

  const gabReady = !!(gabaritoHTML || gabaritoCSS || gabaritoJS);
  const apiKeyOk = isAIAvailable();

  const gabTypes = [];
  if (gabaritoHTML) gabTypes.push('HTML');
  if (gabaritoCSS) gabTypes.push('CSS');
  if (gabaritoJS) gabTypes.push('JS');

  return (
    <section className="flex flex-col gap-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Gabarito Card */}
        <div className={`card bg-base-200 border border-base-300 shadow-md transition-all duration-200 ${gabReady ? 'border-success/40' : ''}`}>
          <div className="card-body items-center text-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-primary">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
            </div>
            <h2 className="card-title text-base">Gabarito</h2>
            <p className="text-sm text-base-content/60">Pasta com arquivos de referência (HTML, CSS, JS)</p>
            <button className="btn btn-primary btn-sm gap-2" onClick={handleGabaritoClick}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
              </svg>
              Selecionar Gabarito
            </button>
            <input ref={gabaritoRef} type="file" accept=".html,.htm" className="hidden" onChange={handleGabaritoFallback} />
            {gabReady && (
              <div className="badge badge-success badge-outline gap-1 text-xs">
                ✓ {gabaritoName} — {gabTypes.join(' + ')}
              </div>
            )}
          </div>
        </div>

        {/* Pasta dos Alunos */}
        <div className={`card bg-base-200 border border-base-300 shadow-md transition-all duration-200 ${!gabReady ? 'opacity-50 pointer-events-none' : ''}`}>
          <div className="card-body items-center text-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-secondary/10 flex items-center justify-center">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-secondary">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <h2 className="card-title text-base">Pasta dos Alunos</h2>
            <p className="text-sm text-base-content/60">Pasta com os arquivos de cada aluno</p>
            <button className="btn btn-secondary btn-sm gap-2" disabled={!gabReady} onClick={handleFolderClick}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
              </svg>
              Selecionar Pasta
            </button>
            <input ref={folderRef} type="file" accept=".html,.htm,.css,.js" multiple webkitdirectory="" className="hidden" onChange={handleFolderFallback} />
          </div>
        </div>
      </div>

      {/* Eval type checkboxes */}
      {gabReady && (
        <div className="flex items-center gap-3 px-4 py-3 bg-base-200 rounded-xl border border-base-300">
          <span className="text-sm font-semibold text-base-content/60">Avaliar:</span>
          {Object.entries(FILE_TYPES).map(([key, info]) => (
            <label key={key} className="flex items-center cursor-pointer gap-1">
              <input
                type="checkbox"
                className={`checkbox checkbox-xs ${key === 'html' ? 'checkbox-primary' : key === 'css' ? 'checkbox-info' : 'checkbox-warning'}`}
                checked={evalTypes[key]}
                onChange={() => toggleEvalType(key)}
              />
              <span className="text-xs font-bold">{info.label}</span>
            </label>
          ))}
        </div>
      )}

      {/* AI Status */}
      {aiEnabled && (
        <div className={`alert ${apiKeyOk ? 'alert-success' : 'alert-warning'} text-sm py-2`}>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            {apiKeyOk ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            )}
          </svg>
          <span>{apiKeyOk ? 'IA ativa — Gemini 2.5 Flash-Lite conectado' : 'Configure VITE_GEMINI_API_KEY no .env e reinicie o servidor'}</span>
        </div>
      )}

      {/* Progress */}
      {isProcessing && (
        <div className="flex flex-col gap-2">
          <div className="flex justify-between text-xs text-base-content/60">
            <span>{progress.text}</span>
            <span>{progress.current} / {progress.total}</span>
          </div>
          <progress
            className="progress progress-primary w-full"
            value={progress.total ? (progress.current / progress.total) * 100 : 0}
            max="100"
          />
        </div>
      )}
    </section>
  );
}
