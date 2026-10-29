'use client';

import { usePrint } from '@/contexts/PrintContext';
import { useApp } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { isAIAvailable, AI_MODEL_LABEL } from '@/utils/aiClient';
import { ActionCard } from '@/components/ui/ActionCard';
import { Card } from '@/components/ui/Card';

export default function PrintUploadSection() {
  const {
    gabaritoType, gabaritoName, gabaritoImages,
    loadPrintGabarito, useCodeAsGabarito,
    loadPrintStudents, printStudents,
    isProcessing, progress,
  } = usePrint();

  const { gabaritoHTML, gabaritoCSS, gabaritoJS, gabaritoName: codeGabName } = useApp();
  const toast = useToast();

  const handleLoadStudents = async () => {
    const result = await loadPrintStudents();
    if (result && result.length > 0) {
      toast.success(`${result.length} aluno(s) processado(s)!`);
    } else if (result && result.length === 0) {
      toast.warning('Nenhuma imagem encontrada na pasta.');
    }
  };

  return (
    <Card>
      <div className="w-full max-w-md mx-auto mb-6">
        <ActionCard
          icon="🖼️"
          title="Prints dos Alunos"
          description={
            printStudents.length > 0
              ? `✓ ${printStudents.length} aluno(s) • ${printStudents.reduce((sum, s) => sum + s.images.length, 0)} print(s)`
              : "Selecione a pasta com as screenshots dos alunos"
          }
          color="fuchsia"
          onClick={handleLoadStudents}
        />
      </div>

      <div className="space-y-4">
        {/* AI Status */}
        {isAIAvailable() && (
          <div className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800 text-sm rounded-lg flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>🤖 {AI_MODEL_LABEL} disponível — avaliação visual por IA habilitada</span>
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
                className="bg-fuchsia-600 h-2 rounded-full transition-all duration-300" 
                style={{ width: `${progress.total ? (progress.current / progress.total) * 100 : 0}%` }}
              ></div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
