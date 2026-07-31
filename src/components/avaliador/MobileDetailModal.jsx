'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useMobile } from '@/contexts/MobileContext';
import { useApp } from '@/contexts/AppContext';
import { useGrading } from '@/contexts/GradingContext';
import { evaluateMobileWithAI, isAIAvailable } from '@/utils/geminiAI';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import ReactMarkdown from 'react-markdown';
import sdk from '@stackblitz/sdk';

const FILE_TYPE_META = {
  app: { emoji: '📱', label: 'App', order: 0 },
  component: { emoji: '🧩', label: 'Components', order: 1 },
  style: { emoji: '🎨', label: 'Styles', order: 2 },
  util: { emoji: '🔧', label: 'Utils', order: 3 },
  config: { emoji: '⚙️', label: 'Config', order: 4 },
  asset: { emoji: '🖼️', label: 'Assets', order: 5 },
  data: { emoji: '🗄️', label: 'Dados', order: 6 },
  other: { emoji: '📁', label: 'Outros', order: 7 },
};

const TABS = [
  { id: 'code', label: 'Código' },
  { id: 'local_expo', label: 'Preview Local' },
  { id: 'errors', label: 'Erros' },
  { id: 'ai', label: 'Avaliação IA' },
];

function LocalExpoPreview({ student }) {
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!student || !student.files) return;
    setSyncing(true);
    setError(null);
    setSynced(false);

    fetch('/api/sync-expo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: student.files })
    })
      .then(res => res.json())
      .then(data => {
        setSyncing(false);
        if (data.success) {
          setSynced(true);
        } else {
          setError(data.error || 'Erro desconhecido');
        }
      })
      .catch(e => {
        setSyncing(false);
        setError(e.message);
      });
  }, [student]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#1e1e1e]">
      <div className="px-4 py-2 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${syncing ? 'bg-amber-500 animate-pulse' : error ? 'bg-rose-500' : 'bg-emerald-500 animate-pulse'}`} />
          Expo Host Local — {student.name}
        </span>
        {syncing && <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Sincronizando arquivos locais...</span>}
        {error && <span className="text-xs text-rose-600 dark:text-rose-400 font-medium">Erro: {error}</span>}
        {synced && !syncing && <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Sincronizado! (Aguarde o Fast Refresh)</span>}
      </div>
      <iframe
        className="flex-1 border-none w-full bg-white"
        src="http://localhost:8081"
        allow="accelerometer; camera; encrypted-media; geolocation; gyroscope; microphone; clipboard-read; clipboard-write"
        title="Local Expo Preview"
        style={{ minHeight: '500px' }}
      />
    </div>
  );
}

const CODE_STYLE = {
  margin: 0, borderRadius: 0, fontSize: '.82rem',
  lineHeight: '1.6', background: '#1e1e1e',
};
const LINE_NUM_STYLE = { color: '#555', minWidth: '2.5em', paddingRight: '1em' };

/**
 * Detect language from filename for syntax highlighting.
 */
function detectLang(filename) {
  if (/\.tsx?$/.test(filename)) return 'tsx';
  if (/\.jsx?$/.test(filename)) return 'jsx';
  if (/\.json$/.test(filename)) return 'json';
  if (/\.css$/.test(filename)) return 'css';
  if (/\.html?$/.test(filename)) return 'html';
  if (/\.md$/.test(filename)) return 'markdown';
  if (/\.ya?ml$/.test(filename)) return 'yaml';
  if (/\.xml$/.test(filename)) return 'xml';
  if (/\.svg$/.test(filename)) return 'xml';
  return 'javascript';
}

// removido StackBlitzPreview
export default function MobileDetailModal() {
  const {
    selectedMobileStudent, setSelectedMobileStudent,
    mobileStudents, mobileAiEvaluations, addMobileAiEvaluation,
  } = useMobile();
  const { aiEnabled } = useApp();
  const { getGrading, setGrade, setComment, setDupla, allowPairs } = useGrading();

  const [activeTab, setActiveTab] = useState('code');
  const [selectedFile, setSelectedFile] = useState(null);
  const [showOnlyImportant, setShowOnlyImportant] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);

  // Grading local state
  const [localNota, setLocalNota] = useState('');
  const [localComentario, setLocalComentario] = useState('');
  const [localDupla, setLocalDupla] = useState('');
  const notaTimerRef = useRef(null);
  const comentarioTimerRef = useRef(null);
  const duplaTimerRef = useRef(null);

  // Sync local state when student changes
  useEffect(() => {
    if (selectedMobileStudent) {
      const g = getGrading(selectedMobileStudent.name);
      setLocalNota(g.nota !== '' ? String(g.nota) : '');
      setLocalComentario(g.comentario || '');
      setLocalDupla(g.dupla || '');
      // Auto-select first important file
      const important = selectedMobileStudent.files.find(f => f.type === 'app')
        || selectedMobileStudent.files.find(f => f.type === 'component')
        || selectedMobileStudent.files[0];
      setSelectedFile(important || null);
      setAiError(null);
    }
  }, [selectedMobileStudent, getGrading]);

  const handleNotaChange = useCallback((val) => {
    if (val === '' || (/^\d{0,3}$/.test(val) && Number(val) <= 100)) {
      setLocalNota(val);
      if (notaTimerRef.current) clearTimeout(notaTimerRef.current);
      notaTimerRef.current = setTimeout(() => {
        if (selectedMobileStudent) setGrade(selectedMobileStudent.name, val === '' ? '' : Number(val));
      }, 600);
    }
  }, [selectedMobileStudent, setGrade]);

  const handleComentarioChange = useCallback((val) => {
    setLocalComentario(val);
    if (comentarioTimerRef.current) clearTimeout(comentarioTimerRef.current);
    comentarioTimerRef.current = setTimeout(() => {
      if (selectedMobileStudent) setComment(selectedMobileStudent.name, val);
    }, 800);
  }, [selectedMobileStudent, setComment]);

  const handleDuplaChange = useCallback((val) => {
    setLocalDupla(val);
    if (duplaTimerRef.current) clearTimeout(duplaTimerRef.current);
    duplaTimerRef.current = setTimeout(() => {
      if (selectedMobileStudent) setDupla(selectedMobileStudent.name, val);
    }, 800);
  }, [selectedMobileStudent, setDupla]);

  const closeModal = useCallback(() => setSelectedMobileStudent(null), [setSelectedMobileStudent]);

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') closeModal(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [closeModal]);

  // Navigation
  const currentIndex = useMemo(() => {
    if (!selectedMobileStudent) return -1;
    return mobileStudents.findIndex(s => s.name === selectedMobileStudent.name);
  }, [selectedMobileStudent, mobileStudents]);

  const navigateStudent = useCallback((dir) => {
    const idx = currentIndex + dir;
    if (idx >= 0 && idx < mobileStudents.length) setSelectedMobileStudent(mobileStudents[idx]);
  }, [currentIndex, mobileStudents, setSelectedMobileStudent]);

  useEffect(() => {
    const h = (e) => {
      if (!selectedMobileStudent) return;
      if (e.key === 'ArrowLeft') navigateStudent(-1);
      if (e.key === 'ArrowRight') navigateStudent(1);
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [selectedMobileStudent, navigateStudent]);

  // AI Evaluation
  const handleAiEvaluate = useCallback(async () => {
    if (!selectedMobileStudent) return;
    if (mobileAiEvaluations[selectedMobileStudent.name]) return;
    setAiLoading(true); setAiError(null);
    try {
      const result = await evaluateMobileWithAI({
        studentName: selectedMobileStudent.name,
        files: selectedMobileStudent.files,
      });
      addMobileAiEvaluation(selectedMobileStudent.name, result);
    } catch (err) { setAiError(err.message); }
    finally { setAiLoading(false); }
  }, [selectedMobileStudent, mobileAiEvaluations, addMobileAiEvaluation]);

  useEffect(() => {
    const hasAI = aiEnabled && isAIAvailable();
    if (activeTab === 'ai' && hasAI && selectedMobileStudent && !mobileAiEvaluations[selectedMobileStudent.name] && !aiLoading) {
      handleAiEvaluate();
    }
  }, [activeTab, aiEnabled, selectedMobileStudent, mobileAiEvaluations, aiLoading, handleAiEvaluate]);

  // Group files by type for sidebar (must be before early return to respect Rules of Hooks)
  const groupedFiles = useMemo(() => {
    if (!selectedMobileStudent) return [];
    const importantTypes = ['app', 'component', 'style'];
    const groups = {};
    for (const f of selectedMobileStudent.files) {
      if (showOnlyImportant && !importantTypes.includes(f.type)) continue;
      if (!groups[f.type]) groups[f.type] = [];
      groups[f.type].push(f);
    }
    return Object.entries(groups).sort(
      ([a], [b]) => (FILE_TYPE_META[a]?.order ?? 99) - (FILE_TYPE_META[b]?.order ?? 99)
    );
  }, [selectedMobileStudent, showOnlyImportant]);

  if (!selectedMobileStudent) return null;

  const s = selectedMobileStudent;
  const hasAI = aiEnabled && isAIAvailable();
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < mobileStudents.length - 1;
  const aiResult = mobileAiEvaluations[s.name];
  const visibleTabs = TABS.filter(t => t.id !== 'ai' || hasAI);

  const errorCount = aiResult?.errors?.filter(e => e.severity === 'error')?.length || 0;
  const warningCount = aiResult?.errors?.filter(e => e.severity === 'warning')?.length || 0;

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
            <div className="flex items-center gap-2">
              <span className="text-lg">📱</span>
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">{s.name}</h2>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {s.files.length} arquivo(s) • React Native
              {aiResult?.nota != null && <> • IA: <strong>{aiResult.nota}%</strong></>}
              <span className="text-xs text-slate-400 dark:text-slate-500 ml-2">({currentIndex + 1}/{mobileStudents.length})</span>
            </p>
          </div>
          {/* Grading inputs */}
          <div className="flex items-center gap-4 shrink-0">
            <div className="flex flex-col gap-1">
              <label className="text-[0.65rem] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Nota (0-100)</label>
              <input
                type="number"
                min="0"
                max="100"
                className="px-2 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-2 focus:ring-violet-500 outline-none w-20 text-center font-bold text-base tabular-nums text-slate-800 dark:text-slate-200"
                placeholder="—"
                value={localNota}
                onChange={e => handleNotaChange(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[0.65rem] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Comentário</label>
              <input
                type="text"
                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-2 focus:ring-violet-500 outline-none w-64 text-sm text-slate-800 dark:text-slate-200"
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

        {/* Error/Warning chips */}
        {aiResult && (errorCount > 0 || warningCount > 0) && (
          <div className="flex gap-2 flex-wrap px-5 py-2">
            {errorCount > 0 && (
              <div className="px-3 py-1 rounded-full border border-rose-500 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/30 text-xs font-bold cursor-pointer hover:bg-rose-100 dark:hover:bg-rose-900/50 flex items-center gap-1.5 transition-colors"
                onClick={() => setActiveTab('errors')}>
                ✕ {errorCount} erro(s)
              </div>
            )}
            {warningCount > 0 && (
              <div className="px-3 py-1 rounded-full border border-amber-500 text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30 text-xs font-bold cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-900/50 flex items-center gap-1.5 transition-colors"
                onClick={() => setActiveTab('errors')}>
                ⚠ {warningCount} aviso(s)
              </div>
            )}
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-5 gap-6 mt-1">
          {visibleTabs.map(t => {
            const isActive = activeTab === t.id;
            return (
              <button key={t.id} role="tab"
                className={`py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
                  isActive 
                    ? 'border-violet-500 text-violet-600 dark:text-violet-400 font-bold' 
                    : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
                }`}
                onClick={() => setActiveTab(t.id)}>
                {t.id === 'errors' && errorCount > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                )}
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden min-h-0 flex bg-slate-50 dark:bg-slate-900/50">
          {/* ─── Code tab: sidebar + code ─── */}
          {activeTab === 'code' && (
            <>
              {/* File Sidebar */}
              <div className="w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Arquivos</span>
                  <label className="flex items-center gap-1.5 cursor-pointer" title="Mostrar apenas arquivos importantes">
                    <input
                      type="checkbox"
                      className="w-3.5 h-3.5 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                      checked={showOnlyImportant}
                      onChange={() => setShowOnlyImportant(!showOnlyImportant)}
                    />
                    <span className="text-[0.65rem] font-bold text-slate-500 dark:text-slate-400 uppercase">Filtrar</span>
                  </label>
                </div>
                <div className="flex-1 overflow-y-auto py-2">
                  {groupedFiles.map(([type, files]) => {
                    const meta = FILE_TYPE_META[type] || FILE_TYPE_META.other;
                    return (
                      <div key={type} className="mb-2">
                        <div className="px-4 py-1.5 text-[0.65rem] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider flex items-center gap-2">
                          <span>{meta.emoji}</span> {meta.label}
                        </div>
                        {files.map(f => {
                          const isSelected = selectedFile?.relativePath === f.relativePath;
                          return (
                            <button
                              key={f.relativePath}
                              className={`w-full text-left px-4 py-1.5 text-xs transition-colors flex items-center gap-2 font-medium ${
                                isSelected 
                                  ? 'bg-violet-50 dark:bg-violet-900/20 text-violet-700 dark:text-violet-300 border-r-2 border-violet-500' 
                                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                              }`}
                              onClick={() => setSelectedFile(f)}
                              title={f.relativePath}
                            >
                              <span className={`opacity-60 font-mono text-[10px] w-5 text-center shrink-0 ${isSelected ? 'text-violet-500 dark:text-violet-400' : ''}`}>
                                {/\.json$/.test(f.name) ? '{}' : /\.tsx?$/.test(f.name) ? 'TS' : '</>'}
                              </span>
                              <span className="truncate">{f.relativePath}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                  {groupedFiles.length === 0 && (
                    <div className="px-4 py-6 text-xs text-slate-400 dark:text-slate-500 text-center font-medium">
                      Nenhum arquivo encontrado
                    </div>
                  )}
                </div>
              </div>

              {/* Code viewer */}
              <div className="flex-1 overflow-auto bg-[#1e1e1e] min-h-0 flex flex-col">
                {selectedFile ? (
                  <>
                    <div className="px-4 py-2 text-xs font-bold text-slate-300 bg-[#252526] border-b border-[#2d2d2d] flex items-center justify-between sticky top-0 z-10 shrink-0">
                      <span>{selectedFile.relativePath}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#37373d] text-slate-300 uppercase">{selectedFile.type}</span>
                    </div>
                    <div className="flex-1 overflow-auto">
                      <SyntaxHighlighter
                        language={detectLang(selectedFile.name)}
                        style={vscDarkPlus}
                        showLineNumbers
                        wrapLines
                        customStyle={CODE_STYLE}
                        lineNumberStyle={LINE_NUM_STYLE}
                      >
                        {selectedFile.content || '// Arquivo vazio'}
                      </SyntaxHighlighter>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-center h-full text-slate-400 dark:text-slate-500 text-sm font-medium bg-slate-50 dark:bg-slate-900">
                    Selecione um arquivo na barra lateral
                  </div>
                )}
              </div>
            </>
          )}

          {/* ─── Local Expo Preview tab ─── */}
          {activeTab === 'local_expo' && <LocalExpoPreview student={s} />}

          {/* ─── Errors tab ─── */}
          {activeTab === 'errors' && (
            <div className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-slate-900/50">
              {!aiResult ? (
                <div className="flex flex-col items-center gap-4 py-16 text-slate-400 dark:text-slate-500">
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  <p className="text-sm font-medium">Execute a avaliação IA para detectar erros</p>
                  {hasAI && (
                    <button className="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-sm font-bold transition-colors shadow-sm flex items-center gap-2 mt-2" onClick={() => setActiveTab('ai')}>
                      🤖 Avaliar com IA
                    </button>
                  )}
                </div>
              ) : aiResult.errors.length === 0 ? (
                <div className="flex flex-col items-center gap-4 py-16 text-emerald-600 dark:text-emerald-500">
                  <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                  <p className="text-lg font-bold">Nenhum erro detectado! 🎉</p>
                </div>
              ) : (
                <div className="flex flex-col gap-4 max-w-4xl mx-auto w-full">
                  <div className="text-sm font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    {aiResult.errors.length} problema(s) encontrado(s)
                  </div>
                  {aiResult.errors.map((err, i) => (
                    <div
                      key={i}
                      className={`bg-white dark:bg-slate-900 rounded-xl overflow-hidden border ${
                        err.severity === 'error' ? 'border-rose-200 dark:border-rose-800/50 shadow-sm ring-1 ring-rose-500/10' :
                        err.severity === 'warning' ? 'border-amber-200 dark:border-amber-800/50 shadow-sm ring-1 ring-amber-500/10' : 'border-sky-200 dark:border-sky-800/50 shadow-sm ring-1 ring-sky-500/10'
                      } p-4 cursor-pointer hover:shadow-md transition-all group`}
                      onClick={() => {
                        const file = s.files.find(f => f.relativePath === err.file);
                        if (file) { setSelectedFile(file); setActiveTab('code'); }
                      }}
                    >
                      <div className="flex items-start gap-4">
                        <span className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 font-bold ${
                          err.severity === 'error' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-400' :
                          err.severity === 'warning' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-400' : 'bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-400'
                        }`}>
                          {err.severity === 'error' ? '✕' : err.severity === 'warning' ? '⚠' : 'ℹ'}
                        </span>
                        <div className="flex-1 min-w-0 pt-1">
                          <p className={`text-sm font-bold ${
                            err.severity === 'error' ? 'text-rose-800 dark:text-rose-300' :
                            err.severity === 'warning' ? 'text-amber-800 dark:text-amber-300' : 'text-sky-800 dark:text-sky-300'
                          }`}>{err.message}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 flex items-center gap-2">
                            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[10px] group-hover:bg-slate-200 dark:group-hover:bg-slate-700 transition-colors">{err.file}</span>
                            {err.line && <span className="font-medium opacity-80">linha {err.line}</span>}
                          </p>
                        </div>
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-slate-400">
                            <polyline points="9 18 15 12 9 6" />
                          </svg>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ─── AI tab ─── */}
          {activeTab === 'ai' && hasAI && (
            <div className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-slate-900/50">
              {aiLoading && (
                <div className="flex flex-col items-center justify-center gap-4 py-16">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-violet-600"></div>
                  <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">Analisando código React Native com IA...</p>
                </div>
              )}
              {aiError && (
                <div className="p-4 bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-300 rounded-xl flex flex-col items-center gap-3 border border-rose-200 dark:border-rose-800/50 mx-auto max-w-2xl">
                  <p className="text-sm font-semibold">{aiError}</p>
                  <button className="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-sm font-bold transition-colors shadow-sm" onClick={handleAiEvaluate}>Tentar novamente</button>
                </div>
              )}
              {aiResult && (
                <div className="flex flex-col gap-6 max-w-4xl mx-auto w-full">
                  {/* Score card */}
                  {aiResult.nota != null && (
                    <div className="bg-gradient-to-r from-violet-500/10 to-fuchsia-500/10 border border-violet-200 dark:border-violet-800/50 rounded-2xl p-6 shadow-sm">
                      <div className="flex items-center gap-5">
                        <div className="w-16 h-16 rounded-full bg-violet-100 dark:bg-violet-900/50 text-violet-600 dark:text-violet-400 flex items-center justify-center text-2xl font-black shrink-0 border border-violet-200 dark:border-violet-800/50">
                          {aiResult.nota}
                        </div>
                        <div>
                          <div className="text-base font-bold text-slate-800 dark:text-slate-200">Nota da IA</div>
                          <div className="text-sm font-medium text-slate-500 dark:text-slate-400">Avaliação automática do código</div>
                        </div>
                        <button
                          className="px-4 py-2 bg-white dark:bg-slate-800 border border-violet-300 dark:border-violet-700 text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-900/30 hover:border-violet-400 dark:hover:border-violet-600 rounded-lg text-sm font-bold transition-all ml-auto shadow-sm"
                          onClick={() => handleNotaChange(String(aiResult.nota))}
                          title="Usar nota da IA"
                        >
                          Usar nota
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Feedback */}
                  <div className="bg-white dark:bg-slate-900 border border-violet-200 dark:border-violet-900/50 rounded-2xl overflow-hidden shadow-sm">
                    <div className="px-5 py-4 bg-violet-50 dark:bg-violet-900/20 border-b border-violet-100 dark:border-violet-900/50 flex items-center gap-2 text-violet-700 dark:text-violet-400 text-sm font-bold uppercase tracking-wider">
                      🤖 Avaliação por IA — React Native
                    </div>
                    <div className="p-6 text-sm leading-relaxed prose prose-sm dark:prose-invert max-w-none prose-violet">
                      <ReactMarkdown>{aiResult.feedback}</ReactMarkdown>
                    </div>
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
