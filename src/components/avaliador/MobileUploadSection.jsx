'use client';

import { useMobile } from '@/contexts/MobileContext';
import { useApp } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { isAIAvailable } from '@/utils/aiClient';
import { ActionCard } from '@/components/ui/ActionCard';
import { Card } from '@/components/ui/Card';

export default function MobileUploadSection() {
  const { loadMobileStudents, mobileStudents, isProcessing, progress } = useMobile();
  const { aiEnabled } = useApp();
  const toast = useToast();

  const handleFolderClick = async () => {
    const result = await loadMobileStudents();
    if (result && result.length > 0) {
      toast.success(`${result.length} projeto(s) carregado(s)!`);
    } else if (result && result.length === 0) {
      toast.warning('Nenhum arquivo React (Vite) encontrado na pasta.');
    }
  };

  const apiKeyOk = isAIAvailable();
  const hasStudents = mobileStudents.length > 0;

  return (
    <Card>
      <div className="w-full max-w-md mx-auto mb-6">
        <ActionCard
          icon="📱"
          title="Projetos Mobile"
          description={
            hasStudents
              ? `✓ ${mobileStudents.length} projeto(s) carregado(s)`
              : "Pasta com subpastas dos alunos (React / Vite / CodeSandbox)"
          }
          color="violet"
          onClick={handleFolderClick}
        />
      </div>

      <div className="space-y-4">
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
            <span>{apiKeyOk ? 'IA ativa — Análise de código React (Vite) disponível' : 'Configure OMNIROUTE_API_KEY no .env.local e reinicie o servidor para avaliação com IA'}</span>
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
                className="bg-violet-600 h-2 rounded-full transition-all duration-300" 
                style={{ width: `${progress.total ? (progress.current / progress.total) * 100 : 0}%` }}
              ></div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
