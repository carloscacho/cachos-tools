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
      <div className="px-4 py-2 bg-base-200 border-b border-base-300 flex items-center justify-between shrink-0">
        <span className="text-xs font-semibold text-base-content/50 uppercase tracking-wider flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${syncing ? 'bg-warning animate-pulse' : error ? 'bg-error' : 'bg-success animate-pulse'}`} />
          Expo Host Local — {student.name}
        </span>
        {syncing && <span className="text-xs text-base-content/50">Sincronizando arquivos locais...</span>}
        {error && <span className="text-xs text-error">Erro: {error}</span>}
        {synced && !syncing && <span className="text-xs text-success">Sincronizado! (Aguarde o Fast Refresh)</span>}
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
  const { getGrading, setGrade, setComment } = useGrading();

  const [activeTab, setActiveTab] = useState('code');
  const [selectedFile, setSelectedFile] = useState(null);
  const [showOnlyImportant, setShowOnlyImportant] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);

  // Grading local state
  const [localNota, setLocalNota] = useState('');
  const [localComentario, setLocalComentario] = useState('');
  const notaTimerRef = useRef(null);
  const comentarioTimerRef = useRef(null);

  // Sync local state when student changes
  useEffect(() => {
    if (selectedMobileStudent) {
      const g = getGrading(selectedMobileStudent.name);
      setLocalNota(g.nota !== '' ? String(g.nota) : '');
      setLocalComentario(g.comentario || '');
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
      <button className={`btn btn-circle btn-ghost btn-lg shrink-0 ${hasPrev ? '' : 'btn-disabled opacity-20'}`}
        onClick={() => navigateStudent(-1)} disabled={!hasPrev} title="← Anterior">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6" /></svg>
      </button>

      {/* Modal */}
      <div className="bg-base-100 border border-base-300 rounded-2xl w-full max-w-[96vw] min-h-[92vh] max-h-[92vh] flex flex-col shadow-2xl animate-[modalIn_.25s_ease]">
        {/* Header */}
        <div className="flex justify-between items-start p-5 pb-0 gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-lg">📱</span>
              <h2 className="text-lg font-bold">{s.name}</h2>
            </div>
            <p className="text-sm text-base-content/50">
              {s.files.length} arquivo(s) • React Native
              {aiResult?.nota != null && <> • IA: <strong>{aiResult.nota}%</strong></>}
              <span className="text-xs text-base-content/30 ml-2">({currentIndex + 1}/{mobileStudents.length})</span>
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

        {/* Error/Warning chips */}
        {aiResult && (errorCount > 0 || warningCount > 0) && (
          <div className="flex gap-2 flex-wrap px-5 py-2">
            {errorCount > 0 && (
              <div className="badge badge-error badge-outline gap-1 text-xs font-semibold cursor-pointer"
                onClick={() => setActiveTab('errors')}>
                ✕ {errorCount} erro(s)
              </div>
            )}
            {warningCount > 0 && (
              <div className="badge badge-warning badge-outline gap-1 text-xs font-semibold cursor-pointer"
                onClick={() => setActiveTab('errors')}>
                ⚠ {warningCount} aviso(s)
              </div>
            )}
          </div>
        )}

        {/* Tabs */}
        <div role="tablist" className="tabs tabs-bordered px-5">
          {visibleTabs.map(t => (
            <button key={t.id} role="tab"
              className={`tab gap-1 ${activeTab === t.id ? 'tab-active font-semibold' : ''}`}
              onClick={() => setActiveTab(t.id)}>
              {t.id === 'errors' && errorCount > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-error" />
              )}
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden min-h-0 flex">
          {/* ─── Code tab: sidebar + code ─── */}
          {activeTab === 'code' && (
            <>
              {/* File Sidebar */}
              <div className="w-56 shrink-0 bg-base-200 border-r border-base-300 flex flex-col overflow-hidden">
                <div className="px-3 py-2 border-b border-base-300 flex items-center justify-between">
                  <span className="text-xs font-semibold text-base-content/50 uppercase tracking-wider">Arquivos</span>
                  <label className="flex items-center gap-1 cursor-pointer" title="Mostrar apenas arquivos importantes">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-xs checkbox-primary"
                      checked={showOnlyImportant}
                      onChange={() => setShowOnlyImportant(!showOnlyImportant)}
                    />
                    <span className="text-[0.6rem] text-base-content/50">Filtrar</span>
                  </label>
                </div>
                <div className="flex-1 overflow-y-auto py-1">
                  {groupedFiles.map(([type, files]) => {
                    const meta = FILE_TYPE_META[type] || FILE_TYPE_META.other;
                    return (
                      <div key={type}>
                        <div className="px-3 py-1.5 text-[0.65rem] font-bold text-base-content/40 uppercase tracking-wider flex items-center gap-1.5">
                          <span>{meta.emoji}</span> {meta.label}
                        </div>
                        {files.map(f => (
                          <button
                            key={f.relativePath}
                            className={`w-full text-left px-3 py-1.5 text-xs hover:bg-base-300 transition-colors flex items-center gap-2 ${
                              selectedFile?.relativePath === f.relativePath ? 'bg-primary/15 text-primary font-semibold border-r-2 border-primary' : 'text-base-content/70'
                            }`}
                            onClick={() => setSelectedFile(f)}
                            title={f.relativePath}
                          >
                            <span className="opacity-50">
                              {/\.json$/.test(f.name) ? '{}' : /\.tsx?$/.test(f.name) ? 'TS' : '</>'}
                            </span>
                            <span className="truncate">{f.relativePath}</span>
                          </button>
                        ))}
                      </div>
                    );
                  })}
                  {groupedFiles.length === 0 && (
                    <div className="px-3 py-4 text-xs text-base-content/30 text-center">
                      Nenhum arquivo encontrado
                    </div>
                  )}
                </div>
              </div>

              {/* Code viewer */}
              <div className="flex-1 overflow-auto bg-[#1e1e1e] min-h-0">
                {selectedFile ? (
                  <>
                    <div className="px-4 py-2 text-xs font-semibold text-base-content/50 bg-base-200 border-b border-base-300 flex items-center justify-between sticky top-0 z-10">
                      <span>{selectedFile.relativePath}</span>
                      <span className="badge badge-ghost badge-xs">{selectedFile.type}</span>
                    </div>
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
                  </>
                ) : (
                  <div className="flex items-center justify-center h-full text-base-content/30 text-sm">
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
            <div className="flex-1 overflow-y-auto p-6">
              {!aiResult ? (
                <div className="flex flex-col items-center gap-4 py-12 text-base-content/30">
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  <p className="text-sm">Execute a avaliação IA para detectar erros</p>
                  {hasAI && (
                    <button className="btn btn-sm btn-primary gap-2" onClick={() => setActiveTab('ai')}>
                      🤖 Avaliar com IA
                    </button>
                  )}
                </div>
              ) : aiResult.errors.length === 0 ? (
                <div className="flex flex-col items-center gap-4 py-12 text-success/50">
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                  <p className="text-sm font-medium">Nenhum erro detectado! 🎉</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="text-sm text-base-content/50 mb-2">
                    {aiResult.errors.length} problema(s) encontrado(s)
                  </div>
                  {aiResult.errors.map((err, i) => (
                    <div
                      key={i}
                      className={`card bg-base-200 border ${
                        err.severity === 'error' ? 'border-error/30' :
                        err.severity === 'warning' ? 'border-warning/30' : 'border-info/30'
                      } p-4 cursor-pointer hover:shadow-md transition-shadow`}
                      onClick={() => {
                        const file = s.files.find(f => f.relativePath === err.file);
                        if (file) { setSelectedFile(file); setActiveTab('code'); }
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <span className={`badge badge-sm shrink-0 ${
                          err.severity === 'error' ? 'badge-error' :
                          err.severity === 'warning' ? 'badge-warning' : 'badge-info'
                        }`}>
                          {err.severity === 'error' ? '✕' : err.severity === 'warning' ? '⚠' : 'ℹ'}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium">{err.message}</p>
                          <p className="text-xs text-base-content/40 mt-1 flex items-center gap-2">
                            <span className="font-mono">{err.file}</span>
                            {err.line && <span>linha {err.line}</span>}
                          </p>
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
            <div className="flex-1 overflow-y-auto p-6">
              {aiLoading && (
                <div className="flex flex-col items-center gap-4 py-12">
                  <span className="loading loading-spinner loading-lg text-violet-400" />
                  <p className="text-sm text-base-content/50">Analisando código React Native com IA...</p>
                </div>
              )}
              {aiError && (
                <div className="alert alert-error flex-col gap-2">
                  <p className="text-sm">{aiError}</p>
                  <button className="btn btn-sm btn-primary" onClick={handleAiEvaluate}>Tentar novamente</button>
                </div>
              )}
              {aiResult && (
                <div className="flex flex-col gap-4">
                  {/* Score card */}
                  {aiResult.nota != null && (
                    <div className="card bg-gradient-to-r from-violet-600/10 to-fuchsia-600/10 border border-violet-500/20 p-5">
                      <div className="flex items-center gap-4">
                        <div className="text-4xl font-bold text-violet-400">{aiResult.nota}</div>
                        <div>
                          <div className="text-sm font-semibold text-base-content/70">Nota da IA</div>
                          <div className="text-xs text-base-content/40">Avaliação automática do código</div>
                        </div>
                        <button
                          className="btn btn-sm btn-outline btn-primary ml-auto gap-1"
                          onClick={() => handleNotaChange(String(aiResult.nota))}
                          title="Usar nota da IA"
                        >
                          Usar nota
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Feedback */}
                  <div className="bg-base-200 border border-violet-500/20 rounded-xl overflow-hidden">
                    <div className="px-5 py-3 bg-violet-500/10 border-b border-violet-500/15 flex items-center gap-2 text-violet-400 text-sm font-semibold">
                      🤖 Avaliação por IA — React Native
                    </div>
                    <div className="p-5 text-sm leading-relaxed prose prose-sm prose-invert max-w-none">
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
      <button className={`btn btn-circle btn-ghost btn-lg shrink-0 ${hasNext ? '' : 'btn-disabled opacity-20'}`}
        onClick={() => navigateStudent(1)} disabled={!hasNext} title="Próximo →">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6" /></svg>
      </button>
    </div>
  );
}
