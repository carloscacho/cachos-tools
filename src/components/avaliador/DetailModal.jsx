'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useApp } from '@/contexts/AppContext';
import { useGrading } from '@/contexts/GradingContext';
import {
  getConcept, getScoreColor,
  extractTagsDFS, countOcc,
  SCORE_LABELS,
} from '@/utils/htmlComparison';
import { countPlagiarismAlerts } from '@/utils/plagiarism';
import { evaluateWithAI, isAIAvailable } from '@/utils/geminiAI';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import ReactMarkdown from 'react-markdown';
import PlagiarismReport from './PlagiarismReport';

const TABS = [
  { id: 'preview', label: 'Preview' },
  { id: 'diff', label: 'Diff de Tags' },
  { id: 'code', label: 'Código' },
  { id: 'plagiarism', label: 'Plágio' },
  { id: 'ai', label: 'Avaliação IA' },
];

const CODE_STYLE = {
  margin: 0, borderRadius: 0, fontSize: '.82rem',
  lineHeight: '1.6', background: '#1e1e1e',
};
const LINE_NUM_STYLE = { color: '#555', minWidth: '2.5em', paddingRight: '1em' };

/**
 * Build full HTML document injecting correct CSS + JS for iframe preview.
 * Busca por tags <link> e <script src="..."> e injeta o conteúdo do filesMap.
 */
function buildFullPreview(htmlContent, filesMap) {
  if (!htmlContent) return '<p>Sem conteúdo HTML</p>';

  let doc = htmlContent;

  // Inject CSS styles from <link> tags
  const linkRegex = /<link([^>]+)>/gi;
  doc = doc.replace(linkRegex, (match, attrs) => {
    if (/rel=["']stylesheet["']/i.test(attrs)) {
      const hrefMatch = attrs.match(/href=["']([^"']+)["']/i);
      if (hrefMatch) {
        const filename = hrefMatch[1].split('/').pop();
        const cssContent = filesMap[filename];
        if (cssContent) {
          return `<style>\n/* Injected from ${filename} */\n${cssContent}\n</style>`;
        }
      }
    }
    return match; // Keep original if not found
  });

  // Inject JS scripts from <script src="..."> tags
  const scriptRegex = /<script([^>]*)>[\s\S]*?<\/script>/gi;
  doc = doc.replace(scriptRegex, (match, attrs) => {
    const srcMatch = attrs.match(/src=["']([^"']+)["']/i);
    if (srcMatch) {
      const filename = srcMatch[1].split('/').pop();
      const jsContent = filesMap[filename];
      if (jsContent) {
        return `<script>\n// Injected from ${filename}\n${jsContent}\n</script>`;
      }
    }
    return match; // Keep original if not found or if it's an inline script
  });

  return doc;
}

export default function DetailModal() {
  const {
    selectedStudent, setSelectedStudent,
    gabaritoHTML, gabaritoCSS, gabaritoJS,
    gabaritoFilesMap, gabaritoHtmlFiles,
    aiEnabled, aiEvaluations, addAiEvaluation,
    plagiarismResults, students,
  } = useApp();
  const { getGrading, setGrade, setComment, setDupla, allowPairs } = useGrading();

  const [activeTab, setActiveTab] = useState('preview');
  
  // Selection states for Preview
  const [selectedGabHtml, setSelectedGabHtml] = useState(null);
  const [selectedStudHtml, setSelectedStudHtml] = useState(null);

  // Selection states for Code
  const [selectedGabCode, setSelectedGabCode] = useState(null);
  const [selectedStudCode, setSelectedStudCode] = useState(null);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);

  // Grading local state + debounce
  const [localNota, setLocalNota] = useState('');
  const [localComentario, setLocalComentario] = useState('');
  const [localDupla, setLocalDupla] = useState('');
  const notaTimerRef = useRef(null);
  const comentarioTimerRef = useRef(null);
  const duplaTimerRef = useRef(null);
  const notaRef = useRef(null);
  const comentarioRef = useRef(null);

  // Sync local state when student changes
  useEffect(() => {
    if (selectedStudent) {
      const g = getGrading(selectedStudent.name);
      setLocalNota(g.nota !== '' ? String(g.nota) : '');
      setLocalComentario(g.comentario || '');
      setLocalDupla(g.dupla || '');
    }
  }, [selectedStudent, getGrading]);

  const handleNotaChange = useCallback((val) => {
    // Allow empty or numbers 0-100
    if (val === '' || (/^\d{0,3}$/.test(val) && Number(val) <= 100)) {
      setLocalNota(val);
      if (notaTimerRef.current) clearTimeout(notaTimerRef.current);
      notaTimerRef.current = setTimeout(() => {
        if (selectedStudent) setGrade(selectedStudent.name, val === '' ? '' : Number(val));
      }, 600);
    }
  }, [selectedStudent, setGrade]);

  const handleComentarioChange = useCallback((val) => {
    setLocalComentario(val);
    if (comentarioTimerRef.current) clearTimeout(comentarioTimerRef.current);
    comentarioTimerRef.current = setTimeout(() => {
      if (selectedStudent) setComment(selectedStudent.name, val);
    }, 800);
  }, [selectedStudent, setComment]);

  const handleDuplaChange = useCallback((val) => {
    setLocalDupla(val);
    if (duplaTimerRef.current) clearTimeout(duplaTimerRef.current);
    duplaTimerRef.current = setTimeout(() => {
      if (selectedStudent) setDupla(selectedStudent.name, val);
    }, 800);
  }, [selectedStudent, setDupla]);

  // Synced scrolling refs
  const codeLeftRef = useRef(null);
  const codeRightRef = useRef(null);
  const isSyncing = useRef(false);

  // Get files and sort
  const gabaritoAllFiles = useMemo(() => {
    return Object.keys(gabaritoFilesMap || {}).sort((a, b) => {
      if (a.toLowerCase() === 'index.html') return -1;
      if (b.toLowerCase() === 'index.html') return 1;
      return a.localeCompare(b);
    });
  }, [gabaritoFilesMap]);

  const alunoAllFiles = useMemo(() => {
    return Object.keys(selectedStudent?.filesMap || {}).sort((a, b) => {
      if (a.toLowerCase() === 'index.html') return -1;
      if (b.toLowerCase() === 'index.html') return 1;
      return a.localeCompare(b);
    });
  }, [selectedStudent]);

  useEffect(() => { 
    if (selectedStudent) {
      const gHtmls = gabaritoHtmlFiles || [];
      const sHtmls = selectedStudent.htmlFiles || [];
      setSelectedGabHtml(gHtmls.length > 0 ? gHtmls[0] : null);
      setSelectedStudHtml(sHtmls.length > 0 ? sHtmls[0] : null);

      setSelectedGabCode(gabaritoAllFiles.length > 0 ? gabaritoAllFiles[0] : null);
      setSelectedStudCode(alunoAllFiles.length > 0 ? alunoAllFiles[0] : null);

      setActiveTab('preview'); 
      setAiError(null); 
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStudent]);

  const handleSelectHtml = (file, section) => {
    const sHtmls = selectedStudent?.htmlFiles || [];
    const gHtmls = gabaritoHtmlFiles || [];
    if (section === 'gabarito') {
      if (selectedGabHtml === file) setSelectedGabHtml(null);
      else {
        setSelectedGabHtml(file);
        if (sHtmls.includes(file)) setSelectedStudHtml(file);
      }
    } else {
      if (selectedStudHtml === file) setSelectedStudHtml(null);
      else {
        setSelectedStudHtml(file);
        if (gHtmls.includes(file)) setSelectedGabHtml(file);
      }
    }
  };

  const handleSelectCode = (file, section) => {
    const sAll = Object.keys(selectedStudent?.filesMap || {});
    const gAll = Object.keys(gabaritoFilesMap || {});
    if (section === 'gabarito') {
      if (selectedGabCode === file) setSelectedGabCode(null);
      else {
        setSelectedGabCode(file);
        if (sAll.includes(file)) setSelectedStudCode(file);
      }
    } else {
      if (selectedStudCode === file) setSelectedStudCode(null);
      else {
        setSelectedStudCode(file);
        if (gAll.includes(file)) setSelectedGabCode(file);
      }
    }
  };

  const closeModal = useCallback(() => setSelectedStudent(null), [setSelectedStudent]);

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') closeModal(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [closeModal]);

  const handleAiEvaluate = useCallback(async () => {
    if (!selectedStudent) return;
    if (aiEvaluations[selectedStudent.name]) return;
    setAiLoading(true); setAiError(null);
    try {
      const gabarito = { html: gabaritoHTML, css: gabaritoCSS, js: gabaritoJS };
      const result = await evaluateWithAI(gabarito, selectedStudent);
      addAiEvaluation(selectedStudent.name, result);
    } catch (err) { setAiError(err.message); }
    finally { setAiLoading(false); }
  }, [selectedStudent, gabaritoHTML, gabaritoCSS, gabaritoJS, aiEvaluations, addAiEvaluation]);

  useEffect(() => {
    const hasAI = aiEnabled && isAIAvailable();
    if (activeTab === 'ai' && hasAI && selectedStudent && !aiEvaluations[selectedStudent.name] && !aiLoading) {
      handleAiEvaluate();
    }
  }, [activeTab, aiEnabled, selectedStudent, aiEvaluations, aiLoading, handleAiEvaluate]);

  const currentIndex = useMemo(() => {
    if (!selectedStudent) return -1;
    return students.findIndex(s => s.name === selectedStudent.name && s.fileName === selectedStudent.fileName);
  }, [selectedStudent, students]);

  const navigateStudent = useCallback((dir) => {
    const idx = currentIndex + dir;
    if (idx >= 0 && idx < students.length) setSelectedStudent(students[idx]);
  }, [currentIndex, students, setSelectedStudent]);

  useEffect(() => {
    const h = (e) => {
      if (!selectedStudent) return;
      if (e.target.tagName === 'INPUT' && e.target.type === 'text') return;
      if (e.target.tagName === 'TEXTAREA') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigateStudent(-1);
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        navigateStudent(1);
      }
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [selectedStudent, navigateStudent]);

  // Synced scroll handler
  const handleSyncScroll = useCallback((source) => {
    if (isSyncing.current) return;
    isSyncing.current = true;
    const target = source === 'left' ? codeRightRef.current : codeLeftRef.current;
    const src = source === 'left' ? codeLeftRef.current : codeRightRef.current;
    if (target && src) {
      target.scrollTop = src.scrollTop;
      target.scrollLeft = src.scrollLeft;
    }
    requestAnimationFrame(() => { isSyncing.current = false; });
  }, []);

  if (!selectedStudent || (!gabaritoHTML && !gabaritoCSS && !gabaritoJS)) return null;

  const s = selectedStudent;
  const { final, dim1, dim2, dim3, focusType = 'html' } = s.scores;
  const concept = getConcept(final);
  const scoreColor = getScoreColor(final);
  const labels = SCORE_LABELS[focusType] || SCORE_LABELS.html;
  const hasAI = aiEnabled && isAIAvailable();
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < students.length - 1;

  const visibleTabs = TABS.filter(t => t.id !== 'ai' || hasAI);

  const getLangForFile = (f) => {
    if (!f) return 'text';
    const ext = f.split('.').pop().toLowerCase();
    return ext === 'js' ? 'javascript' : ext;
  };

  // Build full preview documents with correct CSS+JS injected per HTML file
  const gabaritoHTMLContent = selectedGabHtml ? gabaritoFilesMap[selectedGabHtml] : null;
  const studentHTMLContent = selectedStudHtml ? s.filesMap[selectedStudHtml] : null;

  const gabaritoPreview = gabaritoHTMLContent ? buildFullPreview(gabaritoHTMLContent, gabaritoFilesMap || {}) : '';
  const studentPreview = studentHTMLContent ? buildFullPreview(studentHTMLContent, s.filesMap || {}) : '';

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
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">{s.name}</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {s.fileName} — Conceito {concept} • {final}%
              <span className="text-xs text-slate-400 dark:text-slate-500 ml-2">({currentIndex + 1}/{students.length})</span>
            </p>
          </div>
          {/* Grading inputs */}
          <div className="flex items-center gap-4 shrink-0">
            <div className="flex flex-col gap-1">
              <label className="text-[0.65rem] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Nota (0-100)</label>
              <input
                ref={notaRef}
                type="number"
                min="0"
                max="100"
                className="px-2 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none w-20 text-center font-bold text-base tabular-nums text-slate-800 dark:text-slate-200"
                placeholder="—"
                value={localNota}
                onChange={e => handleNotaChange(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Tab' && !e.shiftKey) {
                    e.preventDefault();
                    if (comentarioRef.current) comentarioRef.current.focus();
                  }
                }}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[0.65rem] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Comentário</label>
              <input
                ref={comentarioRef}
                type="text"
                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none w-64 text-sm text-slate-800 dark:text-slate-200"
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

        {/* Score chips */}
        <div className="flex gap-2 flex-wrap px-5 py-3">
          {[
            { label: `Score Final (${labels.type})`, val: final, color: scoreColor },
            { label: labels.dim1.label, val: dim1, color: labels.dim1.color, note: `(${labels.dim1.weight})` },
            { label: labels.dim2.label, val: dim2, color: labels.dim2.color, note: `(${labels.dim2.weight})` },
            { label: labels.dim3.label, val: dim3, color: labels.dim3.color, note: `(${labels.dim3.weight})` },
          ].map((c, i) => (
            <div key={i} className="px-3 py-1 rounded-full border text-xs font-bold flex items-center gap-1.5"
              style={{ color: c.color, borderColor: `${c.color}40`, backgroundColor: `${c.color}10` }}>
              {c.label}: <strong>{c.val}%</strong> {c.note || ''}
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-5 gap-6">
          {visibleTabs.map(t => {
            const isActive = activeTab === t.id;
            return (
              <button key={t.id} role="tab"
                className={`py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
                  isActive 
                    ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400 font-bold' 
                    : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
                }`}
                onClick={() => setActiveTab(t.id)}>
                {t.id === 'plagiarism' && countPlagiarismAlerts(plagiarismResults, s.name) > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                )}
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden min-h-0 flex flex-col bg-slate-50 dark:bg-slate-900/50">
          {/* ─── Preview tab: full document with CSS+JS ─── */}
          {activeTab === 'preview' && (
            <div className="flex flex-1 min-h-0 bg-[#181818] border-t border-slate-200 dark:border-slate-800">
              
              <FileExplorer 
                gabaritoFiles={gabaritoHtmlFiles || []}
                alunoFiles={s.htmlFiles || []}
                selectedGab={selectedGabHtml}
                selectedStud={selectedStudHtml}
                onSelect={handleSelectHtml}
              />

              {/* Previews */}
              <div className="flex-1 flex min-w-0 bg-slate-300 dark:bg-slate-800 gap-px">
                
                {selectedGabHtml && (
                  <div className="bg-white flex flex-col flex-1 min-w-0">
                    <div className="px-4 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                      <span>Gabarito</span>
                      <span className="opacity-70 normal-case font-mono bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded">{selectedGabHtml}</span>
                    </div>
                    <iframe className="flex-1 border-none bg-white w-full" srcDoc={gabaritoPreview} sandbox="allow-scripts" title="Preview gabarito" />
                  </div>
                )}

                {selectedStudHtml && (
                  <div className="bg-white flex flex-col flex-1 min-w-0">
                    <div className="px-4 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                      <span>Aluno</span>
                      <span className="opacity-70 normal-case font-mono bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded">{selectedStudHtml}</span>
                    </div>
                    <iframe className="flex-1 border-none bg-white w-full" srcDoc={studentPreview} sandbox="allow-scripts" title="Preview aluno" />
                  </div>
                )}
                
                {!selectedGabHtml && !selectedStudHtml && (
                  <div className="flex-1 flex items-center justify-center text-slate-400 dark:text-slate-500 italic bg-slate-50 dark:bg-slate-900">
                    Selecione um arquivo de visualização na barra lateral.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ─── Diff tab ─── */}
          {activeTab === 'diff' && <DiffTab gabaritoHTML={gabaritoHTML} student={s} />}

          {/* ─── Code tab with synced scrolling ─── */}
          {activeTab === 'code' && (
            <div className="flex flex-1 min-h-0 bg-[#181818] border-t border-slate-200 dark:border-slate-800">
              
              <FileExplorer 
                gabaritoFiles={gabaritoAllFiles}
                alunoFiles={alunoAllFiles}
                selectedGab={selectedGabCode}
                selectedStud={selectedStudCode}
                onSelect={handleSelectCode}
              />

              <div className="flex-1 flex min-w-0 bg-[#2d2d2d] gap-px">
                {selectedGabCode && (
                  <div className="flex flex-col flex-1 min-w-0 overflow-hidden bg-[#1e1e1e]">
                    <div className="px-4 py-2 text-xs font-bold text-slate-300 bg-[#252526] uppercase tracking-wider border-b border-[#2d2d2d] shrink-0 flex justify-between items-center">
                      <span>Gabarito</span>
                      <span className="opacity-70 normal-case font-mono bg-[#37373d] px-2 py-0.5 rounded">{selectedGabCode}</span>
                    </div>
                    <div
                      ref={codeLeftRef}
                      className="flex-1 min-h-0 overflow-auto bg-[#1e1e1e]"
                      onScroll={() => handleSyncScroll('left')}
                    >
                      <SyntaxHighlighter language={getLangForFile(selectedGabCode)} style={vscDarkPlus} showLineNumbers wrapLines customStyle={CODE_STYLE} lineNumberStyle={LINE_NUM_STYLE}>
                        {gabaritoFilesMap[selectedGabCode] || ''}
                      </SyntaxHighlighter>
                    </div>
                  </div>
                )}
                
                {selectedStudCode && (
                  <div className="flex flex-col flex-1 min-w-0 overflow-hidden bg-[#1e1e1e]">
                    <div className="px-4 py-2 text-xs font-bold text-slate-300 bg-[#252526] uppercase tracking-wider border-b border-[#2d2d2d] shrink-0 flex justify-between items-center">
                      <span>Aluno</span>
                      <span className="opacity-70 normal-case font-mono bg-[#37373d] px-2 py-0.5 rounded">{selectedStudCode}</span>
                    </div>
                    <div
                      ref={codeRightRef}
                      className="flex-1 min-h-0 overflow-auto bg-[#1e1e1e]"
                      onScroll={() => handleSyncScroll('right')}
                    >
                      <SyntaxHighlighter language={getLangForFile(selectedStudCode)} style={vscDarkPlus} showLineNumbers wrapLines customStyle={CODE_STYLE} lineNumberStyle={LINE_NUM_STYLE}>
                        {s.filesMap[selectedStudCode] || ''}
                      </SyntaxHighlighter>
                    </div>
                  </div>
                )}

                {!selectedGabCode && !selectedStudCode && (
                  <div className="flex-1 flex items-center justify-center text-slate-400 dark:text-slate-500 italic bg-slate-50 dark:bg-slate-900">
                    Selecione um arquivo de código na barra lateral.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ─── Plagiarism tab ─── */}
          {activeTab === 'plagiarism' && <PlagiarismReport student={s} />}

          {/* ─── AI tab ─── */}
          {activeTab === 'ai' && hasAI && (
            <div className="overflow-y-auto p-6">
              {aiLoading && (
                <div className="flex flex-col items-center justify-center gap-4 py-12">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
                  <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">Analisando com Gemini IA...</p>
                </div>
              )}
              {aiError && (
                <div className="p-4 bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-300 rounded-xl flex flex-col items-center gap-3 border border-rose-200 dark:border-rose-800/50">
                  <p className="text-sm font-semibold">{aiError}</p>
                  <button className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-bold transition-colors shadow-sm" onClick={handleAiEvaluate}>Tentar novamente</button>
                </div>
              )}
              {aiEvaluations[s.name] && (
                <div className="bg-slate-50 dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/50 rounded-2xl overflow-hidden shadow-sm">
                  <div className="px-5 py-3 bg-indigo-50 dark:bg-indigo-900/30 border-b border-indigo-100 dark:border-indigo-900/50 flex items-center gap-2 text-indigo-700 dark:text-indigo-400 text-sm font-bold">
                    🤖 Avaliação por IA — Gemini 2.5 Flash-Lite
                  </div>
                  <div className="p-6 text-sm leading-relaxed prose prose-sm dark:prose-invert max-w-none prose-indigo">
                    <ReactMarkdown>{aiEvaluations[s.name]}</ReactMarkdown>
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

// ─── DiffTab sub-component ───
function DiffTab({ gabaritoHTML, student }) {
  const gabTags = extractTagsDFS(gabaritoHTML);
  const studTags = extractTagsDFS(student.html || '');
  const gabSet = new Set(gabTags);
  const studSet = new Set(studTags);
  const gabCount = countOcc(gabTags);
  const studCount = countOcc(studTags);
  const allTags = new Set([...gabSet, ...studSet]);

  const TagChip = ({ tag, type }) => {
    const cls = type === 'match' 
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400' 
      : type === 'missing' 
      ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-400 opacity-60' 
      : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-400';
    return <span className={`border px-2 py-0.5 rounded text-xs font-mono font-medium ${cls}`}>{`<${tag}> ×${type === 'missing' || type === 'match' ? gabCount[tag] || 0 : studCount[tag] || 0}`}</span>;
  };

  return (
    <div className="grid grid-cols-2 gap-px bg-slate-200 dark:bg-slate-800 flex-1 min-h-0 border-t border-slate-200 dark:border-slate-800" style={{ minHeight: '400px' }}>
      <div className="bg-white dark:bg-slate-900 flex flex-col overflow-hidden">
        <div className="px-4 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">Gabarito — Tags</div>
        <div className="flex-1 overflow-y-auto p-4 flex flex-wrap gap-2 content-start">
          {[...allTags].filter(t => gabSet.has(t)).map(tag => (
            <TagChip key={`g-${tag}`} tag={tag} type={studSet.has(tag) ? 'match' : 'missing'} />
          ))}
        </div>
      </div>
      <div className="bg-white dark:bg-slate-900 flex flex-col overflow-hidden">
        <div className="px-4 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">Aluno — Tags</div>
        <div className="flex-1 overflow-y-auto p-4 flex flex-wrap gap-2 content-start">
          {[...allTags].filter(t => studSet.has(t)).map(tag => (
            <TagChip key={`s-${tag}`} tag={tag} type={gabSet.has(tag) ? 'match' : 'extra'} />
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Componentes Auxiliares ───

function FileIcon({ filename }) {
  const ext = filename.split('.').pop().toLowerCase();
  if (ext === 'html') return <svg className="w-4 h-4 opacity-80 text-[#e34c26] shrink-0" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0l-11 12 11 12 11-12-11-12zm-3.6 15.6l-3.6-3.6 3.6-3.6 1.4 1.4-2.2 2.2 2.2 2.2-1.4 1.4zm7.2 0l-1.4-1.4 2.2-2.2-2.2-2.2 1.4-1.4 3.6 3.6-3.6 3.6z" /></svg>;
  if (ext === 'css') return <svg className="w-4 h-4 opacity-80 text-[#264de4] shrink-0" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0l-11 12 11 12 11-12-11-12zm-3.6 15.6l-3.6-3.6 3.6-3.6 1.4 1.4-2.2 2.2 2.2 2.2-1.4 1.4zm7.2 0l-1.4-1.4 2.2-2.2-2.2-2.2 1.4-1.4 3.6 3.6-3.6 3.6z" /></svg>;
  if (ext === 'js') return <svg className="w-4 h-4 opacity-80 text-[#f7df1e] shrink-0" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0l-11 12 11 12 11-12-11-12zm-3.6 15.6l-3.6-3.6 3.6-3.6 1.4 1.4-2.2 2.2 2.2 2.2-1.4 1.4zm7.2 0l-1.4-1.4 2.2-2.2-2.2-2.2 1.4-1.4 3.6 3.6-3.6 3.6z" /></svg>;
  return <svg className="w-4 h-4 opacity-60 text-gray-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>;
}

function FileExplorer({ gabaritoFiles, alunoFiles, selectedGab, selectedStud, onSelect }) {
  const [gabOpen, setGabOpen] = useState(true);
  const [studOpen, setStudOpen] = useState(true);

  return (
    <div className="w-56 flex-shrink-0 flex flex-col border-r border-[#2d2d2d] bg-[#1e1e1e] text-[#cccccc] text-[13px] font-sans select-none overflow-y-auto">
      <div className="px-4 py-3 text-[11px] font-bold tracking-widest text-[#cccccc] uppercase opacity-80 mt-1 mb-1">
        Explorer
      </div>
      
      {/* Gabarito Folder */}
      <div className="flex flex-col">
        <div 
          className="flex items-center gap-1 px-2 py-1 cursor-pointer hover:bg-[#2a2d2e] font-semibold"
          onClick={() => setGabOpen(!gabOpen)}
        >
          <svg className={`w-3.5 h-3.5 transition-transform ${gabOpen ? 'rotate-90' : ''}`} viewBox="0 0 16 16" fill="currentColor"><path d="M6.22 3.22a.75.75 0 011.06 0l4.25 4.25a.75.75 0 010 1.06l-4.25 4.25a.75.75 0 01-1.06-1.06L9.94 8 6.22 4.28a.75.75 0 010-1.06z"/></svg>
          Gabarito
        </div>
        {gabOpen && gabaritoFiles.map(f => (
          <div 
            key={f}
            onClick={() => onSelect(f, 'gabarito')}
            className={`flex items-center gap-2 pl-6 pr-4 py-1.5 cursor-pointer hover:bg-[#2a2d2e] ${selectedGab === f ? 'bg-[#37373d] text-white' : 'text-[#cccccc]'}`}
          >
            <FileIcon filename={f} />
            <span className="truncate">{f}</span>
          </div>
        ))}
      </div>

      {/* Aluno Folder */}
      <div className="flex flex-col mt-3">
        <div 
          className="flex items-center gap-1 px-2 py-1 cursor-pointer hover:bg-[#2a2d2e] font-semibold"
          onClick={() => setStudOpen(!studOpen)}
        >
          <svg className={`w-3.5 h-3.5 transition-transform ${studOpen ? 'rotate-90' : ''}`} viewBox="0 0 16 16" fill="currentColor"><path d="M6.22 3.22a.75.75 0 011.06 0l4.25 4.25a.75.75 0 010 1.06l-4.25 4.25a.75.75 0 01-1.06-1.06L9.94 8 6.22 4.28a.75.75 0 010-1.06z"/></svg>
          Aluno
        </div>
        {studOpen && alunoFiles.map(f => (
          <div 
            key={f}
            onClick={() => onSelect(f, 'aluno')}
            className={`flex items-center gap-2 pl-6 pr-4 py-1.5 cursor-pointer hover:bg-[#2a2d2e] ${selectedStud === f ? 'bg-[#37373d] text-white' : 'text-[#cccccc]'}`}
          >
            <FileIcon filename={f} />
            <span className="truncate">{f}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
