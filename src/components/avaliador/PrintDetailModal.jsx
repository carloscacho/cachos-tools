'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { usePrint } from '@/contexts/PrintContext';
import { useApp } from '@/contexts/AppContext';
import { useGrading } from '@/contexts/GradingContext';
import { evaluatePrintWithAI, checkPrintPlagiarismWithAI, isAIAvailable } from '@/utils/geminiAI';
import { resizeImageForAI } from '@/utils/imageHash';
import ReactMarkdown from 'react-markdown';

const TABS = [
  { id: 'preview', label: 'Preview' },
  { id: 'plagiarism', label: 'Plágio' },
  { id: 'ai', label: 'Avaliação IA' },
];

/**
 * Build full HTML document combining HTML + CSS + JS for iframe preview.
 */
function buildFullPreview(html, css, js) {
  if (!html && !css && !js) return '<p>Sem conteúdo</p>';
  const hasHtmlTag = html && /<html/i.test(html);
  if (hasHtmlTag) {
    let doc = html;
    if (css) {
      const styleTag = `<style>\n${css}\n</style>`;
      doc = /<\/head>/i.test(doc) ? doc.replace(/<\/head>/i, `${styleTag}\n</head>`) : styleTag + '\n' + doc;
    }
    if (js) {
      const scriptTag = `<script>\n${js}\n</script>`;
      doc = /<\/body>/i.test(doc) ? doc.replace(/<\/body>/i, `${scriptTag}\n</body>`) : doc + '\n' + scriptTag;
    }
    return doc;
  }
  return `<!DOCTYPE html><html><head><meta charset="UTF-8">${css ? `<style>${css}</style>` : ''}</head><body>${html || ''}${js ? `<script>${js}</script>` : ''}</body></html>`;
}

export default function PrintDetailModal() {
  const {
    selectedPrintStudent, setSelectedPrintStudent,
    gabaritoType, gabaritoImages,
    printStudents, printPlagiarism,
    printAiEvaluations, addPrintAiEvaluation,
    printAiPlagiarism, addPrintAiPlagiarism,
  } = usePrint();

  const { gabaritoHTML, gabaritoCSS, gabaritoJS } = useApp();
  const { getGrading, setGrade, setComment, setDupla, confirmPlagiarism, allowPairs } = useGrading();

  const [activeTab, setActiveTab] = useState('preview');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);

  // Image navigation
  const [currentMediaIdx, setCurrentMediaIdx] = useState(0);
  const [currentGabIdx, setCurrentGabIdx] = useState(0);

  // Grading local state + debounce
  const [localNota, setLocalNota] = useState('');
  const [localComentario, setLocalComentario] = useState('');
  const [localDupla, setLocalDupla] = useState('');
  const notaTimerRef = useRef(null);
  const comentarioTimerRef = useRef(null);
  const duplaTimerRef = useRef(null);

  const s = selectedPrintStudent;

  // Sync local state when student changes
  useEffect(() => {
    if (s) {
      const g = getGrading(s.name);
      setLocalNota(g.nota !== '' ? String(g.nota) : '');
      setLocalComentario(g.comentario || '');
      setLocalDupla(g.dupla || '');
      setCurrentMediaIdx(0);
      setCurrentGabIdx(0);
      setActiveTab('preview');
      setAiError(null);
    }
  }, [s, getGrading]);

  const handleNotaChange = useCallback((val) => {
    if (val === '' || (/^\d{0,3}$/.test(val) && Number(val) <= 100)) {
      setLocalNota(val);
      if (notaTimerRef.current) clearTimeout(notaTimerRef.current);
      notaTimerRef.current = setTimeout(() => {
        if (s) setGrade(s.name, val === '' ? '' : Number(val));
      }, 600);
    }
  }, [s, setGrade]);

  const handleComentarioChange = useCallback((val) => {
    setLocalComentario(val);
    if (comentarioTimerRef.current) clearTimeout(comentarioTimerRef.current);
    comentarioTimerRef.current = setTimeout(() => {
      if (s) setComment(s.name, val);
    }, 800);
  }, [s, setComment]);

  const handleDuplaChange = useCallback((val) => {
    setLocalDupla(val);
    if (duplaTimerRef.current) clearTimeout(duplaTimerRef.current);
    duplaTimerRef.current = setTimeout(() => {
      if (s) setDupla(s.name, val);
    }, 800);
  }, [s, setDupla]);

  const closeModal = useCallback(() => setSelectedPrintStudent(null), [setSelectedPrintStudent]);

  // Keyboard navigation
  useEffect(() => {
    const h = (e) => {
      if (e.key === 'Escape') closeModal();
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [closeModal]);

  const currentIndex = useMemo(() => {
    if (!s) return -1;
    return printStudents.findIndex(st => st.name === s.name);
  }, [s, printStudents]);

  const navigateStudent = useCallback((dir) => {
    const idx = currentIndex + dir;
    if (idx >= 0 && idx < printStudents.length) {
      setSelectedPrintStudent(printStudents[idx]);
    }
  }, [currentIndex, printStudents, setSelectedPrintStudent]);

  useEffect(() => {
    const h = (e) => {
      if (!s) return;
      if (e.key === 'ArrowLeft') navigateStudent(-1);
      if (e.key === 'ArrowRight') navigateStudent(1);
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [s, navigateStudent]);

  // AI evaluation
  const handleAiEvaluate = useCallback(async () => {
    if (!s) return;
    if (printAiEvaluations[s.name]) return;
    setAiLoading(true);
    setAiError(null);
    try {
      // Resize images for API
      const studentImgs = await Promise.all(
        s.images.map(img => resizeImageForAI(img.dataUrl))
      );

      const gabImgs = gabaritoType === 'image' && gabaritoImages.length > 0
        ? await Promise.all(gabaritoImages.map(img => resizeImageForAI(img.dataUrl)))
        : null;

      const gabCode = gabaritoType === 'code'
        ? { html: gabaritoHTML, css: gabaritoCSS, js: gabaritoJS }
        : null;

      const result = await evaluatePrintWithAI({
        studentName: s.name,
        studentImages: studentImgs,
        gabaritoImages: gabImgs,
        gabaritoCode: gabCode,
      });

      addPrintAiEvaluation(s.name, result);

      // Auto-fill grade if IA provided one and there's no manual grade
      if (result.nota !== null) {
        const g = getGrading(s.name);
        if (g.nota === '') {
          setGrade(s.name, result.nota);
          setLocalNota(String(result.nota));
        }
      }
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  }, [s, gabaritoType, gabaritoImages, gabaritoHTML, gabaritoCSS, gabaritoJS, printAiEvaluations, addPrintAiEvaluation, getGrading, setGrade]);

  if (!s) return null;

  const allMedia = s ? [...(s.images || []), ...(s.documents || [])] : [];
  // Clamp index to valid range — prevents crash when switching to a student with fewer media items
  const safeMediaIdx = allMedia.length > 0 ? Math.min(currentMediaIdx, allMedia.length - 1) : 0;

  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < printStudents.length - 1;
  const hasAI = isAIAvailable();
  const visibleTabs = TABS.filter(t => t.id !== 'ai' || hasAI);

  // Plagiarism results for this student
  const myPlagResults = printPlagiarism.filter(
    r => r.studentA === s.name || r.studentB === s.name
  );

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-[200] flex items-center justify-center gap-3 p-6 animate-[fadeIn_.2s_ease]"
      onClick={e => { if (e.target === e.currentTarget) closeModal(); }}>

      {/* Prev */}
      <button className={`w-12 h-12 flex items-center justify-center rounded-full hover:bg-white/20 text-white transition-colors shrink-0 ${hasPrev ? '' : 'opacity-20 cursor-not-allowed pointer-events-none'}`}
        onClick={() => navigateStudent(-1)} disabled={!hasPrev} title="← Anterior">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6" /></svg>
      </button>

      {/* Modal */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-[96vw] min-h-[92vh] max-h-[92vh] flex flex-col shadow-2xl animate-[modalIn_.25s_ease] overflow-hidden">
        {/* Header */}
        <div className="flex justify-between items-start p-5 pb-0 gap-4">
          <div className="flex-1 min-w-0 pr-2">
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">{s.name}</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {s.images.length} print{s.images.length !== 1 ? 's' : ''}
              {s.documents && s.documents.length > 0 && ` • ${s.documents.length} documento${s.documents.length !== 1 ? 's' : ''}`}
              <span className="text-xs text-slate-400 dark:text-slate-500 ml-2">({currentIndex + 1}/{printStudents.length})</span>
            </p>
          </div>
          {/* Grading inputs */}
          <div className="flex items-center gap-4 shrink-0">
            <button
              className="px-3 py-1.5 border border-rose-500 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white rounded-lg text-xs font-bold transition-colors"
              onClick={() => {
                const msg = "tipo de arquivo errado no envio era para enviar prints";
                setGrade(s.name, 20);
                setLocalNota('20');
                setComment(s.name, msg);
                setLocalComentario(msg);
              }}
              title="Dar nota 20 por envio incorreto"
            >
              Formato Incorreto
            </button>
            <div className="flex flex-col gap-1">
              <label className="text-[0.65rem] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Nota (0-100)</label>
              <input
                type="number"
                min="0"
                max="100"
                className="px-2 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-2 focus:ring-fuchsia-500 outline-none w-20 text-center font-bold text-base tabular-nums text-slate-800 dark:text-slate-200"
                placeholder="—"
                value={localNota}
                onChange={e => handleNotaChange(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[0.65rem] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Comentário</label>
              <input
                type="text"
                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-2 focus:ring-fuchsia-500 outline-none w-64 text-sm text-slate-800 dark:text-slate-200"
                placeholder="Observação..."
                value={localComentario}
                onChange={e => handleComentarioChange(e.target.value)}
              />
            </div>
            {allowPairs && (
              <div className="flex flex-col gap-1 border-l border-slate-200 dark:border-slate-800 pl-4 ml-1">
                <label className="text-[0.65rem] font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">Dupla</label>
                <input
                  type="text"
                  className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-sky-300 dark:border-sky-800/50 rounded-lg focus:ring-2 focus:ring-sky-500 outline-none w-40 text-sm text-slate-800 dark:text-slate-200"
                  placeholder="Nome do parceiro..."
                  value={localDupla}
                  onChange={e => handleDuplaChange(e.target.value)}
                />
              </div>
            )}
            <button className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors ml-2" onClick={closeModal}>✕</button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-5 gap-6 mt-2">
          {visibleTabs.map(t => {
            const isActive = activeTab === t.id;
            return (
              <button key={t.id} role="tab"
                className={`py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
                  isActive 
                    ? 'border-fuchsia-500 text-fuchsia-600 dark:text-fuchsia-400 font-bold' 
                    : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
                }`}
                onClick={() => setActiveTab(t.id)}>
                {t.id === 'plagiarism' && myPlagResults.filter(r => r.isSuspect).length > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                )}
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden min-h-0 flex flex-col bg-slate-50 dark:bg-slate-900/50">

          {/* ─── Preview tab ─── */}
          {activeTab === 'preview' && (
            <div className="flex flex-col bg-slate-200 dark:bg-slate-800 flex-1 min-h-0" style={{ minHeight: '400px' }}>
              {/* Student side */}
              <div className="bg-white dark:bg-slate-900 flex flex-col flex-1 h-full">
                <div className="px-4 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span>Aluno — {s.name}</span>
                  {allMedia.length > 1 && (
                    <div className="flex items-center gap-2">
                      <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors disabled:opacity-30 disabled:hover:bg-transparent" disabled={safeMediaIdx === 0} onClick={() => setCurrentMediaIdx(i => i - 1)}>‹</button>
                      <span className="text-[0.6rem] font-bold tabular-nums">{safeMediaIdx + 1}/{allMedia.length}</span>
                      <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors disabled:opacity-30 disabled:hover:bg-transparent" disabled={safeMediaIdx >= allMedia.length - 1} onClick={() => setCurrentMediaIdx(i => i + 1)}>›</button>
                    </div>
                  )}
                </div>
                <div className="flex-1 overflow-auto bg-slate-100 dark:bg-slate-950 p-4 relative flex flex-col">
                  {allMedia.length > 0 ? (
                    (() => {
                      const media = allMedia[safeMediaIdx];
                      if (!media) return null; // Guard: index temporarily out of sync
                      if (media.hash !== undefined) { // It's an image
                        return (
                          <div className="flex-1 flex items-center justify-center min-h-0">
                            <img
                              src={media.dataUrl}
                              alt={`Print ${currentMediaIdx + 1}`}
                              className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
                            />
                          </div>
                        );
                      } else {
                        // It's a document
                        if (media.type?.includes('pdf') || media.name.toLowerCase().endsWith('.pdf')) {
                          return (
                            <iframe
                              src={media.url}
                              className="w-full flex-1 border-none rounded-lg shadow-lg bg-white min-h-[500px]"
                              title="Preview PDF"
                            />
                          );
                        } else {
                          return (
                          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-slate-500 dark:text-slate-400">
                              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                <polyline points="14 2 14 8 20 8" />
                                <line x1="16" y1="13" x2="8" y2="13" />
                                <line x1="16" y1="17" x2="8" y2="17" />
                                <polyline points="10 9 9 9 8 9" />
                              </svg>
                              <div className="text-center">
                                <p className="font-semibold text-lg text-slate-700 dark:text-slate-300">{media.name}</p>
                                <p className="text-sm mt-1">O formato deste arquivo não suporta preview no navegador.</p>
                                <p className="text-xs mt-3 opacity-70 font-medium">Lembre-se de marcar "Formato Incorreto" se o aluno não enviou prints.</p>
                              </div>
                            </div>
                          );
                        }
                      }
                    })()
                  ) : (
                    <div className="flex-1 flex items-center justify-center">
                      <p className="text-slate-400 dark:text-slate-500 text-sm font-medium">Nenhum arquivo enviado</p>
                    </div>
                  )}
                </div>
                {/* Thumbnail strip */}
                {allMedia.length > 1 && (
                  <div className="flex gap-2 p-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 overflow-x-auto shrink-0">
                    {allMedia.map((media, i) => (
                      <button
                        key={i}
                        className={`w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 transition-all flex items-center justify-center bg-white dark:bg-slate-800 ${
                          i === safeMediaIdx ? 'border-fuchsia-500 shadow-md ring-2 ring-fuchsia-500/20' : 'border-transparent opacity-60 hover:opacity-100 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                        onClick={() => setCurrentMediaIdx(i)}
                        title={media.name}
                      >
                        {media.hash !== undefined ? (
                          <img src={media.dataUrl} alt={media.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-[0.6rem] font-bold text-slate-500 dark:text-slate-400 uppercase px-1 overflow-hidden overflow-ellipsis">{media.name.split('.').pop()}</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ─── Plagiarism tab ─── */}
          {activeTab === 'plagiarism' && (
            <PrintPlagiarismTab
              student={s}
              results={myPlagResults}
              printStudents={printStudents}
              printAiPlagiarism={printAiPlagiarism}
              addPrintAiPlagiarism={addPrintAiPlagiarism}
              confirmPlagiarism={confirmPlagiarism}
              getGrading={getGrading}
            />
          )}

          {/* ─── AI tab ─── */}
          {activeTab === 'ai' && hasAI && (
            <div className="overflow-y-auto p-6">
              {!printAiEvaluations[s.name] && !aiLoading && !aiError && (
                <div className="flex flex-col items-center gap-4 py-12">
                  <button className="px-6 py-3 bg-fuchsia-600 hover:bg-fuchsia-700 text-white rounded-xl font-bold transition-colors shadow-sm flex items-center gap-2" onClick={handleAiEvaluate}>
                    🤖 Avaliar com Gemini Vision
                  </button>
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Avaliação visual automática do print</p>
                </div>
              )}
              {aiLoading && (
                <div className="flex flex-col items-center justify-center gap-4 py-12">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-fuchsia-600"></div>
                  <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">Analisando prints com Gemini Vision...</p>
                </div>
              )}
              {aiError && (
                <div className="p-4 bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-300 rounded-xl flex flex-col items-center gap-3 border border-rose-200 dark:border-rose-800/50">
                  <p className="text-sm font-semibold">{aiError}</p>
                  <button className="px-4 py-2 bg-fuchsia-600 hover:bg-fuchsia-700 text-white rounded-lg text-sm font-bold transition-colors shadow-sm" onClick={handleAiEvaluate}>Tentar novamente</button>
                </div>
              )}
              {printAiEvaluations[s.name] && (
                <div className="bg-slate-50 dark:bg-slate-900 border border-fuchsia-200 dark:border-fuchsia-900/50 rounded-2xl overflow-hidden shadow-sm">
                  <div className="px-5 py-3 bg-fuchsia-50 dark:bg-fuchsia-900/30 border-b border-fuchsia-100 dark:border-fuchsia-900/50 flex items-center justify-between text-fuchsia-700 dark:text-fuchsia-400 text-sm font-bold">
                    <span>🤖 Avaliação por IA — Gemini Vision</span>
                    {printAiEvaluations[s.name].nota !== null && (
                      <span className="px-3 py-1 rounded-full bg-fuchsia-100 dark:bg-fuchsia-900/50 border border-fuchsia-200 dark:border-fuchsia-800 text-xs font-black">
                        Nota IA: {printAiEvaluations[s.name].nota}
                      </span>
                    )}
                  </div>
                  <div className="p-6 text-sm leading-relaxed prose prose-sm dark:prose-invert max-w-none prose-fuchsia">
                    <ReactMarkdown>{printAiEvaluations[s.name].feedback}</ReactMarkdown>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Next */}
      <button className={`w-12 h-12 flex items-center justify-center rounded-full hover:bg-white/20 text-white transition-colors shrink-0 ${hasNext ? '' : 'opacity-20 cursor-not-allowed pointer-events-none'}`}
        onClick={() => navigateStudent(1)} disabled={!hasNext} title="Próximo →">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6" /></svg>
      </button>
    </div>
  );
}


// ─── Plagiarism sub-component ───
function PrintPlagiarismTab({ student, results, printStudents, printAiPlagiarism, addPrintAiPlagiarism, confirmPlagiarism, getGrading }) {
  const [loadingKey, setLoadingKey] = useState(null);
  const [error, setError] = useState(null);

  if (results.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-emerald-600 dark:text-emerald-400">
        <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
        </div>
        <div className="text-center">
          <h3 className="font-bold text-lg text-slate-800 dark:text-slate-200">Nenhuma suspeita de plágio visual</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs mt-1">Este aluno não apresentou similaridade visual significativa com outros prints.</p>
        </div>
      </div>
    );
  }

  const handleAiCheck = async (pair) => {
    const key = `${pair.studentA}|${pair.studentB}`;
    if (printAiPlagiarism[key]) return;
    setLoadingKey(key);
    setError(null);
    try {
      const studA = printStudents.find(st => st.name === pair.studentA);
      const studB = printStudents.find(st => st.name === pair.studentB);

      const imgsA = await Promise.all((studA?.images || []).slice(0, 2).map(img =>
        resizeImageForAI(img.dataUrl)
      ));
      const imgsB = await Promise.all((studB?.images || []).slice(0, 2).map(img =>
        resizeImageForAI(img.dataUrl)
      ));

      const result = await checkPrintPlagiarismWithAI(imgsA, imgsB, pair.studentA, pair.studentB, pair.similarity);
      addPrintAiPlagiarism(key, result);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingKey(null);
    }
  };

  return (
    <div className="overflow-y-auto p-6 flex flex-col gap-6">
      <div className="flex items-center gap-2 text-amber-600 dark:text-amber-500 font-bold text-sm bg-amber-50 dark:bg-amber-900/20 p-3 rounded-lg border border-amber-200 dark:border-amber-800/50 self-start">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
        {results.filter(r => r.isSuspect).length} par(es) suspeito(s)
      </div>

      <div className="flex flex-col gap-4">
        {results.map((pair, idx) => {
          const otherName = pair.studentA === student.name ? pair.studentB : pair.studentA;
          const otherStudent = printStudents.find(st => st.name === otherName);
          const key = `${pair.studentA}|${pair.studentB}`;
          const hasAiResult = printAiPlagiarism[key];
          const isLoading = loadingKey === key;

          const gA = getGrading(pair.studentA);
          const gB = getGrading(pair.studentB);
          const isConfirmed = gA.plagio && gB.plagio;

          return (
            <div key={idx} className={`bg-white dark:bg-slate-900 rounded-xl overflow-hidden border ${pair.isSuspect ? 'border-amber-400 dark:border-amber-500 shadow-md ring-1 ring-amber-400/20' : 'border-slate-200 dark:border-slate-800 opacity-80'}`}>
              <div className="p-5 flex flex-col gap-4">
                {/* Header */}
                <div className="flex justify-between items-start gap-3 flex-wrap">
                  <div>
                    <span className="font-bold text-base text-slate-800 dark:text-slate-100">{otherName}</span>
                    <div className="flex gap-2 mt-2 flex-wrap items-center">
                      <span className={`px-2 py-0.5 rounded text-xs font-bold border ${pair.similarity >= 85 ? 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-900/50 dark:text-rose-300 dark:border-rose-800' : pair.similarity >= 70 ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-800' : 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-800'}`}>
                        {pair.similarity}% similar
                      </span>
                      {pair.pairMatches.length > 0 && (
                        <span className="px-2 py-0.5 rounded text-xs font-semibold border bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-900/30 dark:text-rose-400 dark:border-rose-800">{pair.pairMatches.length} par(es) de prints</span>
                      )}
                      {pair.isSuspect && <span className="px-2 py-0.5 rounded text-xs font-bold border bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/50 dark:text-amber-400 dark:border-amber-700 animate-pulse">⚠ Suspeito</span>}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0 flex-wrap">
                    {/* Confirmar Plágio */}
                    <button
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border ${isConfirmed ? 'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-900/30 dark:text-rose-400 dark:border-rose-800 cursor-default' : 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600'}`}
                      disabled={isConfirmed}
                      onClick={() => confirmPlagiarism(pair.studentA, pair.studentB)}
                      title={isConfirmed ? 'Plágio já confirmado' : 'Confirmar plágio e aplicar nota 20 para ambos'}
                    >
                      {isConfirmed ? '✓ Plágio Confirmado' : '⚠ Confirmar Plágio'}
                    </button>
                    {isAIAvailable() && !hasAiResult && (
                      <button className="px-3 py-1.5 rounded-lg text-xs font-bold transition-colors bg-fuchsia-600 hover:bg-fuchsia-700 text-white flex items-center gap-1" disabled={isLoading} onClick={() => handleAiCheck(pair)}>
                        {isLoading ? <><div className="animate-spin rounded-full h-3 w-3 border-b-2 border-white"></div> Analisando...</> : '🤖 IA'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Comparison thumbnails */}
                {otherStudent && (
                  <div className="grid grid-cols-2 gap-4 mt-2">
                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{student.name}</span>
                      <div className="flex gap-2 overflow-x-auto pb-2">
                        {student.images.slice(0, 3).map((img, i) => (
                          <img key={i} src={img.dataUrl} alt={`${student.name} ${i}`} className="w-24 h-24 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm shrink-0" />
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{otherName}</span>
                      <div className="flex gap-2 overflow-x-auto pb-2">
                        {otherStudent.images.slice(0, 3).map((img, i) => (
                          <img key={i} src={img.dataUrl} alt={`${otherName} ${i}`} className="w-24 h-24 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm shrink-0" />
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* AI result */}
                {hasAiResult && (
                  <div className="bg-slate-50 dark:bg-slate-900 border border-fuchsia-200 dark:border-fuchsia-900/50 rounded-xl overflow-hidden mt-2">
                    <div className="px-4 py-2 bg-fuchsia-50 dark:bg-fuchsia-900/30 border-b border-fuchsia-100 dark:border-fuchsia-900/50 flex items-center gap-2 text-fuchsia-700 dark:text-fuchsia-400 text-xs font-bold">🤖 Análise de IA</div>
                    <div className="p-4 text-sm leading-relaxed prose prose-sm dark:prose-invert max-w-none prose-fuchsia">
                      <ReactMarkdown>{printAiPlagiarism[key]}</ReactMarkdown>
                    </div>
                  </div>
                )}

                {error && loadingKey === key && <div className="text-rose-600 dark:text-rose-400 font-medium text-sm mt-2">{error}</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
