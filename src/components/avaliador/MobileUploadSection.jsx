'use client';

import { useMobile } from '@/contexts/MobileContext';
import { useApp } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { isAIAvailable } from '@/utils/geminiAI';

export default function MobileUploadSection() {
  const { loadMobileStudents, mobileStudents, isProcessing, progress } = useMobile();
  const { aiEnabled } = useApp();
  const toast = useToast();

  const handleFolderClick = async () => {
    const result = await loadMobileStudents();
    if (result && result.length > 0) {
      toast.success(`${result.length} projeto(s) carregado(s)!`);
    } else if (result && result.length === 0) {
      toast.warning('Nenhum arquivo React Native encontrado na pasta.');
    }
  };

  const apiKeyOk = isAIAvailable();
  const hasStudents = mobileStudents.length > 0;

  return (
    <section className="flex flex-col gap-4">
      {/* Upload Card */}
      <div className={`card bg-base-200 border border-base-300 shadow-md transition-all duration-200 ${hasStudents ? 'border-success/40' : ''}`}>
        <div className="card-body items-center text-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500/20 to-fuchsia-500/20 flex items-center justify-center">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-violet-400">
              <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
              <line x1="12" y1="18" x2="12.01" y2="18" />
            </svg>
          </div>
          <h2 className="card-title text-base">Projetos Mobile</h2>
          <p className="text-sm text-base-content/60">
            Pasta com subpastas dos alunos (React Native / Snack Expo)
          </p>
          <p className="text-xs text-base-content/40">
            Estrutura: Raiz / NomeAluno / NomeProjeto / App.js, components/, ...
          </p>
          <button className="btn btn-sm gap-2 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white border-none hover:from-violet-700 hover:to-fuchsia-700" onClick={handleFolderClick}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
            </svg>
            Selecionar Pasta dos Alunos
          </button>
          {hasStudents && (
            <div className="badge badge-success badge-outline gap-1 text-xs">
              ✓ {mobileStudents.length} aluno(s) carregado(s)
            </div>
          )}
        </div>
      </div>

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
          <span>{apiKeyOk ? 'IA ativa — Análise de código React Native disponível' : 'Configure VITE_GEMINI_API_KEY no .env para avaliação com IA'}</span>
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
            className="progress progress-secondary w-full"
            value={progress.total ? (progress.current / progress.total) * 100 : 0}
            max="100"
          />
        </div>
      )}
    </section>
  );
}
