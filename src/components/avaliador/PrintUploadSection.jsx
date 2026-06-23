'use client';

import { useRef } from 'react';
import { usePrint } from '@/contexts/PrintContext';
import { useApp } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { isAIAvailable } from '@/utils/geminiAI';

export default function PrintUploadSection() {
  const {
    gabaritoType, gabaritoName, gabaritoImages,
    loadPrintGabarito, useCodeAsGabarito,
    loadPrintStudents, printStudents,
    isProcessing, progress,
  } = usePrint();

  const { gabaritoHTML, gabaritoCSS, gabaritoJS, gabaritoName: codeGabName } = useApp();
  const toast = useToast();

  const hasCodeGabarito = !!(gabaritoHTML || gabaritoCSS || gabaritoJS);
  const gabReady = gabaritoType !== null;

  const handleLoadImageGabarito = async () => {
    const result = await loadPrintGabarito();
    if (result) {
      toast.success(`Gabarito (prints) carregado: ${result}`);
    } else if (result === null) {
      // Cancelled or no images found
    }
  };

  const handleUseCodeGabarito = () => {
    useCodeAsGabarito(codeGabName);
    toast.success('Usando gabarito de código como referência');
  };

  const handleLoadStudents = async () => {
    const result = await loadPrintStudents();
    if (result && result.length > 0) {
      toast.success(`${result.length} aluno(s) processado(s)!`);
    } else if (result && result.length === 0) {
      toast.warning('Nenhuma imagem encontrada na pasta.');
    }
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Gabarito Card */}
        <div className={`card bg-base-200 border border-base-300 shadow-md transition-all duration-200 ${gabReady ? 'border-success/40' : ''}`}>
          <div className="card-body items-center text-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-primary">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            </div>
            <h2 className="card-title text-base">Gabarito (Referência)</h2>
            <p className="text-sm text-base-content/60">Prints de referência ou código renderizado</p>

            <div className="flex gap-2 flex-wrap justify-center">
              <button className="btn btn-primary btn-sm gap-2" onClick={handleLoadImageGabarito}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
                Carregar Prints
              </button>
              {hasCodeGabarito && (
                <button
                  className={`btn btn-sm gap-2 ${gabaritoType === 'code' ? 'btn-success btn-outline' : 'btn-ghost'}`}
                  onClick={handleUseCodeGabarito}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="16 18 22 12 16 6" />
                    <polyline points="8 6 2 12 8 18" />
                  </svg>
                  Usar Código
                </button>
              )}
            </div>

            {gabReady && (
              <div className="badge badge-success badge-outline gap-1 text-xs">
                ✓ {gabaritoName} — {gabaritoType === 'image' ? `${gabaritoImages.length} imagem(ns)` : 'Código'}
              </div>
            )}

            {/* Gabarito thumbnails */}
            {gabaritoType === 'image' && gabaritoImages.length > 0 && (
              <div className="flex gap-2 mt-1 flex-wrap justify-center">
                {gabaritoImages.slice(0, 4).map((img, i) => (
                  <img
                    key={i}
                    src={img.dataUrl}
                    alt={img.name}
                    className="w-16 h-16 object-cover rounded-lg border border-base-300 shadow-sm"
                  />
                ))}
                {gabaritoImages.length > 4 && (
                  <div className="w-16 h-16 rounded-lg border border-base-300 bg-base-300 flex items-center justify-center text-xs font-bold text-base-content/50">
                    +{gabaritoImages.length - 4}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Pasta dos Alunos (Prints) */}
        <div className={`card bg-base-200 border border-base-300 shadow-md transition-all duration-200 ${!gabReady ? 'opacity-50 pointer-events-none' : ''}`}>
          <div className="card-body items-center text-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-secondary/10 flex items-center justify-center">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-secondary">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <h2 className="card-title text-base">Prints dos Alunos</h2>
            <p className="text-sm text-base-content/60">Pasta com subpastas por aluno contendo screenshots</p>
            <button className="btn btn-secondary btn-sm gap-2" disabled={!gabReady} onClick={handleLoadStudents}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
              </svg>
              Selecionar Pasta
            </button>

            {printStudents.length > 0 && (
              <div className="badge badge-success badge-outline gap-1 text-xs">
                ✓ {printStudents.length} aluno(s) • {printStudents.reduce((sum, s) => sum + s.images.length, 0)} print(s)
              </div>
            )}
          </div>
        </div>
      </div>

      {/* AI Status */}
      {isAIAvailable() && (
        <div className="alert alert-success text-sm py-2">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>🤖 Gemini Vision disponível — avaliação visual por IA habilitada</span>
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
