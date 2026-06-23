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
  const { getGrading, setGrade, setComment, confirmPlagiarism } = useGrading();

  const [activeTab, setActiveTab] = useState('preview');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);

  // Image navigation
  const [currentImageIdx, setCurrentImageIdx] = useState(0);
  const [currentGabIdx, setCurrentGabIdx] = useState(0);

  // Grading local state + debounce
  const [localNota, setLocalNota] = useState('');
  const [localComentario, setLocalComentario] = useState('');
  const notaTimerRef = useRef(null);
  const comentarioTimerRef = useRef(null);

  const s = selectedPrintStudent;

  // Sync local state when student changes
  useEffect(() => {
    if (s) {
      const g = getGrading(s.name);
      setLocalNota(g.nota !== '' ? String(g.nota) : '');
      setLocalComentario(g.comentario || '');
      setCurrentImageIdx(0);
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
      <button className={`btn btn-circle btn-ghost btn-lg shrink-0 ${hasPrev ? '' : 'btn-disabled opacity-20'}`}
        onClick={() => navigateStudent(-1)} disabled={!hasPrev} title="← Anterior">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6" /></svg>
      </button>

      {/* Modal */}
      <div className="bg-base-100 border border-base-300 rounded-2xl w-full max-w-[96vw] min-h-[92vh] max-h-[92vh] flex flex-col shadow-2xl animate-[modalIn_.25s_ease]">
        {/* Header */}
        <div className="flex justify-between items-start p-5 pb-0 gap-4">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold">{s.name}</h2>
            <p className="text-sm text-base-content/50">
              {s.images.length} print{s.images.length !== 1 ? 's' : ''}
              <span className="text-xs text-base-content/30 ml-2">({currentIndex + 1}/{printStudents.length})</span>
            </p>
          </div>
          {/* Grading inputs */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex flex-col gap-1">
              <label className="text-[0.65rem] font-semibold text-base-content/50 uppercase tracking-wider">Nota (0-100)</label>
              <input
                type="number"
                min="0"
                max="100"
                className="input input-sm input-bordered w-20 text-center font-bold text-base tabular-nums"
                placeholder="—"
                value={localNota}
                onChange={e => handleNotaChange(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[0.65rem] font-semibold text-base-content/50 uppercase tracking-wider">Comentário</label>
              <input
                type="text"
                className="input input-sm input-bordered w-56 text-sm"
                placeholder="Observação..."
                value={localComentario}
                onChange={e => handleComentarioChange(e.target.value)}
              />
            </div>
            <button className="btn btn-sm btn-circle btn-ghost ml-1" onClick={closeModal}>✕</button>
          </div>
        </div>

        {/* Tabs */}
        <div role="tablist" className="tabs tabs-bordered px-5 mt-3">
          {visibleTabs.map(t => (
            <button key={t.id} role="tab"
              className={`tab gap-1 ${activeTab === t.id ? 'tab-active font-semibold' : ''}`}
              onClick={() => setActiveTab(t.id)}>
              {t.id === 'plagiarism' && myPlagResults.filter(r => r.isSuspect).length > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-warning" />
              )}
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden min-h-0 flex flex-col">

          {/* ─── Preview tab ─── */}
          {activeTab === 'preview' && (
            <div className="grid grid-cols-2 gap-px bg-base-300 flex-1 min-h-0" style={{ minHeight: '400px' }}>
              {/* Gabarito side */}
              <div className="bg-base-100 flex flex-col">
                <div className="px-4 py-2 text-xs font-semibold text-base-content/50 bg-base-200 uppercase tracking-wider border-b border-base-300 flex items-center justify-between">
                  <span>Gabarito</span>
                  {gabaritoType === 'image' && gabaritoImages.length > 1 && (
                    <div className="flex items-center gap-1">
                      <button className="btn btn-xs btn-ghost" disabled={currentGabIdx === 0} onClick={() => setCurrentGabIdx(i => i - 1)}>‹</button>
                      <span className="text-[0.6rem] tabular-nums">{currentGabIdx + 1}/{gabaritoImages.length}</span>
                      <button className="btn btn-xs btn-ghost" disabled={currentGabIdx >= gabaritoImages.length - 1} onClick={() => setCurrentGabIdx(i => i + 1)}>›</button>
                    </div>
                  )}
                </div>
                <div className="flex-1 overflow-auto flex items-center justify-center bg-neutral/20 p-2">
                  {gabaritoType === 'image' && gabaritoImages.length > 0 ? (
                    <img
                      src={gabaritoImages[currentGabIdx]?.dataUrl}
                      alt="Gabarito"
                      className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
                    />
                  ) : gabaritoType === 'code' ? (
                    <iframe
                      className="w-full h-full border-none bg-white"
                      srcDoc={buildFullPreview(gabaritoHTML, gabaritoCSS, gabaritoJS)}
                      sandbox="allow-scripts"
                      title="Preview gabarito"
                    />
                  ) : (
                    <p className="text-base-content/30 text-sm">Nenhum gabarito carregado</p>
                  )}
                </div>
              </div>

              {/* Student side */}
              <div className="bg-base-100 flex flex-col">
                <div className="px-4 py-2 text-xs font-semibold text-base-content/50 bg-base-200 uppercase tracking-wider border-b border-base-300 flex items-center justify-between">
                  <span>Aluno — {s.name}</span>
                  {s.images.length > 1 && (
                    <div className="flex items-center gap-1">
                      <button className="btn btn-xs btn-ghost" disabled={currentImageIdx === 0} onClick={() => setCurrentImageIdx(i => i - 1)}>‹</button>
                      <span className="text-[0.6rem] tabular-nums">{currentImageIdx + 1}/{s.images.length}</span>
                      <button className="btn btn-xs btn-ghost" disabled={currentImageIdx >= s.images.length - 1} onClick={() => setCurrentImageIdx(i => i + 1)}>›</button>
                    </div>
                  )}
                </div>
                <div className="flex-1 overflow-auto flex items-center justify-center bg-neutral/20 p-2">
                  {s.images.length > 0 ? (
                    <img
                      src={s.images[currentImageIdx]?.dataUrl}
                      alt={`Print ${currentImageIdx + 1}`}
                      className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
                    />
                  ) : (
                    <p className="text-base-content/30 text-sm">Nenhum print</p>
                  )}
                </div>
                {/* Thumbnail strip */}
                {s.images.length > 1 && (
                  <div className="flex gap-1.5 p-2 bg-base-200 border-t border-base-300 overflow-x-auto shrink-0">
                    {s.images.map((img, i) => (
                      <button
                        key={i}
                        className={`w-12 h-12 rounded-md overflow-hidden border-2 shrink-0 transition-all ${
                          i === currentImageIdx ? 'border-primary shadow-md' : 'border-transparent opacity-60 hover:opacity-100'
                        }`}
                        onClick={() => setCurrentImageIdx(i)}
                      >
                        <img src={img.dataUrl} alt={img.name} className="w-full h-full object-cover" />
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
                  <button className="btn btn-primary btn-lg gap-2" onClick={handleAiEvaluate}>
                    🤖 Avaliar com Gemini Vision
                  </button>
                  <p className="text-sm text-base-content/50">Comparação visual automática com o gabarito</p>
                </div>
              )}
              {aiLoading && (
                <div className="flex flex-col items-center gap-4 py-12">
                  <span className="loading loading-spinner loading-lg text-primary" />
                  <p className="text-sm text-base-content/50">Analisando prints com Gemini Vision...</p>
                </div>
              )}
              {aiError && (
                <div className="alert alert-error flex-col gap-2">
                  <p className="text-sm">{aiError}</p>
                  <button className="btn btn-sm btn-primary" onClick={handleAiEvaluate}>Tentar novamente</button>
                </div>
              )}
              {printAiEvaluations[s.name] && (
                <div className="bg-base-200 border border-primary/20 rounded-xl overflow-hidden">
                  <div className="px-5 py-3 bg-primary/10 border-b border-primary/15 flex items-center justify-between text-primary text-sm font-semibold">
                    <span>🤖 Avaliação por IA — Gemini Vision</span>
                    {printAiEvaluations[s.name].nota !== null && (
                      <span className="badge badge-primary badge-lg font-bold">
                        Nota IA: {printAiEvaluations[s.name].nota}
                      </span>
                    )}
                  </div>
                  <div className="p-5 text-sm leading-relaxed prose prose-sm prose-invert max-w-none">
                    <ReactMarkdown>{printAiEvaluations[s.name].feedback}</ReactMarkdown>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Next */}
      <button className={`btn btn-circle btn-ghost btn-lg shrink-0 ${hasNext ? '' : 'btn-disabled opacity-20'}`}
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
      <div className="flex flex-col items-center gap-3 py-16 text-success">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
        <h3 className="font-semibold">Nenhuma suspeita de plágio visual</h3>
        <p className="text-sm text-base-content/50 max-w-xs text-center">Este aluno não apresentou similaridade visual significativa com outros prints.</p>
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
    <div className="overflow-y-auto p-5 flex flex-col gap-4">
      <div className="flex items-center gap-2 text-warning font-semibold text-sm">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
        {results.filter(r => r.isSuspect).length} par(es) suspeito(s)
      </div>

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
          <div key={idx} className={`card bg-base-200 border ${pair.isSuspect ? 'border-warning/30' : 'border-base-300 opacity-80'}`}>
            <div className="card-body p-4 gap-3">
              {/* Header */}
              <div className="flex justify-between items-start gap-3 flex-wrap">
                <div>
                  <span className="font-semibold text-sm">{otherName}</span>
                  <div className="flex gap-1.5 mt-1 flex-wrap">
                    <span className={`badge badge-xs ${pair.similarity >= 85 ? 'badge-error' : pair.similarity >= 70 ? 'badge-warning' : 'badge-success'} font-bold`}>
                      {pair.similarity}% similar
                    </span>
                    {pair.pairMatches.length > 0 && (
                      <span className="badge badge-xs badge-error badge-outline">{pair.pairMatches.length} par(es) de prints</span>
                    )}
                    {pair.isSuspect && <span className="badge badge-xs badge-warning font-bold">⚠ Suspeito</span>}
                  </div>
                </div>
                <div className="flex gap-2 shrink-0 flex-wrap">
                  {/* Confirmar Plágio */}
                  <button
                    className={`btn btn-xs ${isConfirmed ? 'btn-error btn-outline cursor-default' : 'btn-warning'}`}
                    disabled={isConfirmed}
                    onClick={() => confirmPlagiarism(pair.studentA, pair.studentB)}
                    title={isConfirmed ? 'Plágio já confirmado' : 'Confirmar plágio e aplicar nota 20 para ambos'}
                  >
                    {isConfirmed ? '✓ Plágio Confirmado' : '⚠ Confirmar Plágio'}
                  </button>
                  {isAIAvailable() && !hasAiResult && (
                    <button className="btn btn-xs btn-primary" disabled={isLoading} onClick={() => handleAiCheck(pair)}>
                      {isLoading ? <><span className="loading loading-spinner loading-xs" /> Analisando...</> : '🤖 IA'}
                    </button>
                  )}
                </div>
              </div>

              {/* Comparison thumbnails */}
              {otherStudent && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex gap-1 overflow-x-auto">
                    {student.images.slice(0, 3).map((img, i) => (
                      <img key={i} src={img.dataUrl} alt={`${student.name} ${i}`} className="w-20 h-20 object-cover rounded-lg border border-base-300" />
                    ))}
                  </div>
                  <div className="flex gap-1 overflow-x-auto">
                    {otherStudent.images.slice(0, 3).map((img, i) => (
                      <img key={i} src={img.dataUrl} alt={`${otherName} ${i}`} className="w-20 h-20 object-cover rounded-lg border border-base-300" />
                    ))}
                  </div>
                </div>
              )}

              {/* AI result */}
              {hasAiResult && (
                <div className="bg-primary/5 border border-primary/15 rounded-lg overflow-hidden">
                  <div className="px-4 py-2 bg-primary/10 border-b border-primary/10 flex items-center gap-2 text-primary text-xs font-semibold">🤖 Análise de IA</div>
                  <div className="p-4 text-sm leading-relaxed prose prose-sm prose-invert max-w-none">
                    <ReactMarkdown>{printAiPlagiarism[key]}</ReactMarkdown>
                  </div>
                </div>
              )}

              {error && loadingKey === key && <div className="text-error text-sm">{error}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
