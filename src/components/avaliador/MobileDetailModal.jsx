'use client';

import { useState, useEffect, useCallback, useMemo, useRef, memo } from 'react';
import { useMobile } from '@/contexts/MobileContext';
import { useApp } from '@/contexts/AppContext';
import { useGrading } from '@/contexts/GradingContext';
import { evaluateMobileWithAI, analyzeMobileIntegrity, isAIAvailable } from '@/utils/aiClient';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import ReactMarkdown from 'react-markdown';
import sdk from '@stackblitz/sdk';
import GradingFields from './GradingFields';
import AIProviderSelect from './AIProviderSelect';

const TABS = [
  { id: 'project', label: 'Projeto' },
  { id: 'plagiarism', label: 'Plágio' },
  { id: 'ai', label: 'Análise IA' },
];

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
  if (/\.(xml|svg)$/.test(filename)) return 'xml';
  return 'javascript';
}

/**
 * Convert student files into a StackBlitz (create-react-app / EngineBlock) project.
 * EngineBlock is used instead of a Vite WebContainer to avoid timeouts caused by
 * browser privacy/cookie restrictions in iframes, so the Vite structure is adapted.
 *
 * Returns { files, pathMap, openFile } — pathMap maps the student's original
 * relativePath to the path inside StackBlitz (used to open files from AI errors).
 */
function buildStackBlitzProject(files) {
  // Binary files are skipped — StackBlitz only supports text content (SVG is text)
  const entries = files
    .filter(f => !f.isBinary || /\.svg$/i.test(f.name))
    .map(f => ({ orig: f.relativePath, path: f.relativePath, content: f.content || '' }));

  // If all files are inside a single top-level folder (e.g. "Projeto/src/App.js"),
  // strip that folder so they sit at the root.
  if (entries.length > 0) {
    const firstSegment = entries[0].path.split('/')[0];
    const isWrapped = entries.every(e => e.path.startsWith(`${firstSegment}/`));
    if (isWrapped && firstSegment !== 'src' && firstSegment !== 'public') {
      entries.forEach(e => { e.path = e.path.substring(firstSegment.length + 1); });
    }
  }

  const hasRootHtml = entries.some(e => e.path === 'index.html');
  const sbFiles = {};
  const pathMap = {};
  for (const e of entries) {
    // Vite keeps index.html at the root, CRA expects it in public/
    if (hasRootHtml && e.path === 'public/index.html') continue;
    let path = e.path === 'index.html' ? 'public/index.html' : e.path;

    // .jsx → .js and .tsx → .ts for EngineBlock compatibility
    const isJsx = /\.(jsx|tsx)$/i.test(path);
    path = path.replace(/\.jsx$/i, '.js').replace(/\.tsx$/i, '.ts');

    // import App from './App.jsx' → import App from './App'
    let content = e.content.replace(/(import\s+.*?from\s+['"])([^'"]+)\.jsx?(['"])/g, '$1$2$3');
    // EngineBlock (CRA) uses the old JSX transform and requires React in scope
    if (isJsx && !content.includes('import React')) content = `import React from 'react';\n${content}`;

    sbFiles[path] = content;
    pathMap[e.orig] = path;
  }

  // EngineBlock fails if public/index.html is completely missing
  if (!sbFiles['public/index.html']) {
    sbFiles['public/index.html'] = '<!DOCTYPE html><html lang="en"><body><div id="root"></div></body></html>';
  }

  // CRA requires src/index.js (or .ts) as the main entry point
  const viteEntry = Object.keys(sbFiles).find(p => /^(src\/)?(main|index)\.(js|ts)$/i.test(p));
  if (viteEntry && viteEntry !== 'src/index.js') {
    sbFiles['src/index.js'] = sbFiles[viteEntry];
  }

  // CRA template only needs standard dependencies, ignores devDependencies
  sbFiles['package.json'] = JSON.stringify({
    name: 'student-project',
    dependencies: {
      react: '^18.2.0',
      'react-dom': '^18.2.0',
      'react-router-dom': '^6.0.0', // Common in student projects
      'lucide-react': '^0.263.1',
    }
  }, null, 2);

  const isCode = f => /\.(jsx?|tsx?)$/i.test(f.name);
  const important = files.find(f => f.type === 'app' && isCode(f) && /^app\./i.test(f.name))
    || files.find(f => f.type === 'app' && isCode(f))
    || files.find(f => f.type === 'component' && isCode(f));
  const openFile = (important && pathMap[important.relativePath]) || 'src/index.js';

  return { files: sbFiles, pathMap, openFile };
}

/**
 * Full StackBlitz editor (file explorer + editable code + preview).
 * Memoized so typing in the grading fields never re-embeds the project.
 */
const StackBlitzEditor = memo(function StackBlitzEditor({ project, title, vmRef }) {
  const hostRef = useRef(null);
  const [status, setStatus] = useState('loading'); // loading | installing | ready | error
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !project) return;
    let cancelled = false;

    // StackBlitz replaces the target element with an iframe, so embed into a
    // child created outside of React to keep React's DOM untouched.
    const target = document.createElement('div');
    host.replaceChildren(target);
    vmRef.current = null;
    setStatus('loading');
    setError(null);

    const installTimer = setTimeout(() => {
      if (!cancelled) setStatus('installing');
    }, 3000);

    sdk.embedProject(
      target,
      { title, template: 'create-react-app', files: project.files },
      {
        view: 'default',
        openFile: project.openFile,
        showSidebar: true,
        theme: 'dark',
        height: '100%',
      }
    ).then((vm) => {
      if (cancelled) return;
      clearTimeout(installTimer);
      vmRef.current = vm;
      setStatus('ready');
    }).catch((err) => {
      if (cancelled) return;
      clearTimeout(installTimer);
      console.error('StackBlitz embed error:', err);
      setError(err.message || 'Erro ao carregar o projeto');
      setStatus('error');
    });

    return () => {
      cancelled = true;
      clearTimeout(installTimer);
      vmRef.current = null;
      host.replaceChildren();
    };
  }, [project, title, vmRef, reloadKey]);

  const openInNewTab = () => {
    sdk.openProject(
      { title, template: 'create-react-app', files: project.files },
      { openFile: project.openFile, newWindow: true }
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#1e1e1e]">
      {/* Status bar */}
      <div className="px-4 py-2 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${
            status === 'error' ? 'bg-rose-500' :
            status === 'ready' ? 'bg-emerald-500' :
            'bg-amber-500 animate-pulse'
          }`} />
          StackBlitz
          <span className="normal-case font-medium tracking-normal">
            {status === 'loading' && '⏳ Iniciando...'}
            {status === 'installing' && '📦 Instalando dependências...'}
            {status === 'ready' && '✅ Pronto — edições ficam só nesta sessão'}
            {status === 'error' && `❌ ${error}`}
          </span>
        </span>
        <div className="flex items-center gap-2">
          <button
            className="px-2.5 py-1 rounded-md text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            onClick={() => setReloadKey(k => k + 1)}
            title="Descarta as edições e recarrega o projeto original do aluno">
            ↺ Restaurar original
          </button>
          <button
            className="px-2.5 py-1 rounded-md text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            onClick={openInNewTab}
            title="Abrir o projeto no StackBlitz em uma nova aba">
            ↗ Nova aba
          </button>
        </div>
      </div>
      {/* StackBlitz embed host */}
      {/* O iframe vira item flex e cresce até preencher (height="100%" do SDK não resolve aqui) */}
      <div ref={hostRef} className="flex-1 min-h-0 w-full flex flex-col [&>iframe]:flex-1 [&>iframe]:min-h-0 [&>iframe]:w-full [&>iframe]:border-0" />
    </div>
  );
});

export default function MobileDetailModal() {
  const {
    selectedMobileStudent, setSelectedMobileStudent,
    mobileStudents, mobileAiEvaluations, addMobileAiEvaluation,
    mobileAiIntegrity, addMobileAiIntegrity,
    mobilePlagiarism,
  } = useMobile();
  const { aiEnabled } = useApp();
  const { setGrade } = useGrading();

  const [activeTab, setActiveTab] = useState('project');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('ai'); // 'ai' | 'errors'
  const [integrityLoading, setIntegrityLoading] = useState(null); // nome do aluno em análise
  const [integrityErrors, setIntegrityErrors] = useState({});
  const vmRef = useRef(null);

  const project = useMemo(
    () => (selectedMobileStudent ? buildStackBlitzProject(selectedMobileStudent.files) : null),
    [selectedMobileStudent]
  );

  // Reset view when student changes (grading fields reset themselves via key)
  useEffect(() => {
    if (selectedMobileStudent) {
      setActiveTab('project');
      setAiError(null);
      setDrawerOpen(false);
    }
  }, [selectedMobileStudent]);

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
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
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
    if (drawerOpen && drawerTab === 'ai' && hasAI && selectedMobileStudent && !mobileAiEvaluations[selectedMobileStudent.name] && !aiLoading) {
      handleAiEvaluate();
    }
  }, [drawerOpen, drawerTab, aiEnabled, selectedMobileStudent, mobileAiEvaluations, aiLoading, handleAiEvaluate]);

  // Análise de integridade (código de IA + plágio) — somente leitura
  const handleIntegrity = useCallback(async () => {
    if (!selectedMobileStudent) return;
    const name = selectedMobileStudent.name;
    setIntegrityLoading(name);
    setIntegrityErrors(prev => ({ ...prev, [name]: null }));
    try {
      const result = await analyzeMobileIntegrity({
        studentName: name,
        files: selectedMobileStudent.files,
        plagiarismPairs: mobilePlagiarism.filter(r => r.studentA === name || r.studentB === name),
        students: mobileStudents,
      });
      addMobileAiIntegrity(name, result);
    } catch (err) {
      setIntegrityErrors(prev => ({ ...prev, [name]: err.message }));
    } finally {
      setIntegrityLoading(cur => (cur === name ? null : cur));
    }
  }, [selectedMobileStudent, mobilePlagiarism, mobileStudents, addMobileAiIntegrity]);

  // Open a student file (path as reported by the AI) inside the StackBlitz editor
  const openInEditor = useCallback((relativePath) => {
    setActiveTab('project');
    setDrawerOpen(false);
    if (!project || !relativePath) return;
    const key = project.pathMap[relativePath] ? relativePath
      : Object.keys(project.pathMap).find(p => p.endsWith(relativePath) || relativePath.endsWith(p));
    if (key && vmRef.current) vmRef.current.editor.openFile(project.pathMap[key]).catch(() => {});
  }, [project]);

  const myPlagResults = useMemo(() => {
    if (!selectedMobileStudent) return [];
    const name = selectedMobileStudent.name;
    return mobilePlagiarism.filter(r => r.studentA === name || r.studentB === name);
  }, [mobilePlagiarism, selectedMobileStudent]);

  if (!selectedMobileStudent) return null;

  const s = selectedMobileStudent;
  const hasAI = aiEnabled && isAIAvailable();
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < mobileStudents.length - 1;
  const aiResult = mobileAiEvaluations[s.name];

  const errorCount = aiResult?.errors?.filter(e => e.severity === 'error')?.length || 0;
  const warningCount = aiResult?.errors?.filter(e => e.severity === 'warning')?.length || 0;
  const suspectCount = myPlagResults.filter(r => r.isSuspect).length;
  const integrity = mobileAiIntegrity[s.name];
  const integrityFlag = integrity && (['alta', 'media'].includes(integrity.ia.probabilidade) || ['alta', 'media'].includes(integrity.plagio.probabilidade));
  const visibleTabs = TABS.filter(t => t.id !== 'ai' || isAIAvailable());

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-[200] flex items-center justify-center gap-3 p-6 animate-[fadeIn_.2s_ease]"
      onClick={e => { if (e.target === e.currentTarget) closeModal(); }}>

      {/* Prev */}
      <button className={`w-12 h-12 flex items-center justify-center rounded-full hover:bg-white/20 text-white transition-colors shrink-0 ${hasPrev ? '' : 'opacity-20 cursor-not-allowed pointer-events-none'}`}
        onClick={() => navigateStudent(-1)} disabled={!hasPrev} title="← Anterior">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6" /></svg>
      </button>

      {/* Modal */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-[96vw] h-[92vh] flex flex-col shadow-2xl animate-[modalIn_.25s_ease] overflow-hidden">
        {/* Header */}
        <div className="flex justify-between items-start p-5 pb-0 gap-4">
          <div className="flex-1 min-w-0 pr-2">
            <div className="flex items-center gap-2">
              <span className="text-lg">⚛️</span>
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">{s.name}</h2>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {s.files.length} arquivo(s) • React (Vite)
              {aiResult?.nota != null && <> • IA: <strong>{aiResult.nota}%</strong></>}
              <span className="text-xs text-slate-400 dark:text-slate-500 ml-2">({currentIndex + 1}/{mobileStudents.length})</span>
            </p>
          </div>
          {/* Grading inputs */}
          <div className="flex items-center gap-4 shrink-0">
            <GradingFields
              key={s.name}
              studentName={s.name}
              accent="violet"
              wrongFormatMessage="tipo de arquivo errado no envio era para enviar o projeto react"
            />
            <button className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors ml-2" onClick={closeModal}>✕</button>
          </div>
        </div>

        {/* Tabs + Error/Warning chips + drawer toggle */}
        <div className="flex items-center gap-6 px-5 mt-2 border-b border-slate-200 dark:border-slate-800">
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
                {t.id === 'plagiarism' && suspectCount > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                )}
                {t.id === 'ai' && integrityFlag && (
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                )}
                {t.label}
              </button>
            );
          })}
          <div className="ml-auto flex items-center gap-2 flex-wrap py-2">
            {aiResult && errorCount > 0 && (
              <div className="px-3 py-1 rounded-full border border-rose-500 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/30 text-xs font-bold cursor-pointer hover:bg-rose-100 dark:hover:bg-rose-900/50 flex items-center gap-1.5 transition-colors"
                onClick={() => { setDrawerTab('errors'); setDrawerOpen(true); }}>
                ✕ {errorCount} erro(s)
              </div>
            )}
            {aiResult && warningCount > 0 && (
              <div className="px-3 py-1 rounded-full border border-amber-500 text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30 text-xs font-bold cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-900/50 flex items-center gap-1.5 transition-colors"
                onClick={() => { setDrawerTab('errors'); setDrawerOpen(true); }}>
                ⚠ {warningCount} aviso(s)
              </div>
            )}
            {hasAI && (
              <button
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  drawerOpen && drawerTab === 'ai'
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-400 border border-violet-200 dark:border-violet-800/50 hover:bg-violet-100 dark:hover:bg-violet-900/50'
                }`}
                onClick={() => { setDrawerTab('ai'); setDrawerOpen(prev => drawerTab === 'ai' ? !prev : true); }}>
                🤖 Avaliação IA
              </button>
            )}
            {aiResult && (aiResult.errors?.length > 0) && (
              <button
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  drawerOpen && drawerTab === 'errors'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/50 hover:bg-rose-100 dark:hover:bg-rose-900/50'
                }`}
                onClick={() => { setDrawerTab('errors'); setDrawerOpen(prev => drawerTab === 'errors' ? !prev : true); }}>
                ⚠ Erros
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden min-h-0 flex flex-col relative">
          {/* ─── Project tab: StackBlitz (kept mounted so edits survive tab switches) ─── */}
          <div className={`flex-1 min-h-0 flex flex-col ${activeTab === 'project' ? '' : 'hidden'}`}>
            <StackBlitzEditor project={project} title={`Projeto: ${s.name}`} vmRef={vmRef} />
          </div>

          {/* ─── Plagiarism tab ─── */}
          {activeTab === 'plagiarism' && (
            <MobilePlagiarismTab
              student={s}
              results={myPlagResults}
              students={mobileStudents}
              onOpenStudent={(name) => {
                const other = mobileStudents.find(st => st.name === name);
                if (other) setSelectedMobileStudent(other);
              }}
            />
          )}

          {/* ─── AI analysis tab ─── */}
          {activeTab === 'ai' && (
            <MobileAiTab
              student={s}
              integrity={integrity}
              loading={integrityLoading === s.name}
              error={integrityErrors[s.name]}
              onAnalyze={handleIntegrity}
              evaluation={aiResult}
              evalLoading={aiLoading}
              evalError={aiError}
              onEvaluate={handleAiEvaluate}
              onUseGrade={(nota) => setGrade(s.name, nota)}
              onOpenFile={openInEditor}
              onOpenPlagiarism={() => setActiveTab('plagiarism')}
            />
          )}

          {/* ─── Drawer (AI / Errors) ─── */}
          <div className={`absolute bottom-0 left-0 right-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-[0_-8px_30px_rgba(0,0,0,0.15)] transition-all duration-300 ease-in-out z-20 flex flex-col ${
            drawerOpen ? 'max-h-[40%] opacity-100' : 'max-h-0 opacity-0 overflow-hidden border-t-0'
          }`}>
            {/* Drawer header */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 shrink-0">
              <div className="flex items-center gap-4">
                {hasAI && (
                  <button
                    className={`text-xs font-bold transition-colors flex items-center gap-1.5 pb-0.5 ${
                      drawerTab === 'ai' ? 'text-violet-600 dark:text-violet-400 border-b-2 border-violet-500' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
                    }`}
                    onClick={() => setDrawerTab('ai')}>
                    🤖 Avaliação IA
                  </button>
                )}
                <button
                  className={`text-xs font-bold transition-colors flex items-center gap-1.5 pb-0.5 ${
                    drawerTab === 'errors' ? 'text-rose-600 dark:text-rose-400 border-b-2 border-rose-500' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                  onClick={() => setDrawerTab('errors')}>
                  ⚠ Erros {aiResult?.errors?.length > 0 && `(${aiResult.errors.length})`}
                </button>
              </div>
              <button
                className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-500 transition-colors text-xs"
                onClick={() => setDrawerOpen(false)}
                title="Fechar">
                ✕
              </button>
            </div>

            {/* Drawer content */}
            <div className="flex-1 overflow-y-auto p-5">
              {/* ─── AI Tab ─── */}
              {drawerTab === 'ai' && hasAI && (
                <>
                  {aiLoading && (
                    <div className="flex items-center gap-4 py-6 justify-center">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-violet-600"></div>
                      <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">Analisando código React com IA...</p>
                    </div>
                  )}
                  {aiError && (
                    <div className="p-4 bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-300 rounded-xl flex items-center gap-3 border border-rose-200 dark:border-rose-800/50 max-w-2xl mx-auto">
                      <p className="text-sm font-semibold flex-1">{aiError}</p>
                      <button className="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm shrink-0" onClick={handleAiEvaluate}>Tentar novamente</button>
                    </div>
                  )}
                  {aiResult && (
                    <div className="flex gap-6 max-w-full">
                      {/* Score card */}
                      {aiResult.nota != null && (
                        <div className="bg-gradient-to-r from-violet-500/10 to-fuchsia-500/10 border border-violet-200 dark:border-violet-800/50 rounded-xl p-4 shadow-sm shrink-0 flex items-center gap-4">
                          <div className="w-14 h-14 rounded-full bg-violet-100 dark:bg-violet-900/50 text-violet-600 dark:text-violet-400 flex items-center justify-center text-xl font-black shrink-0 border border-violet-200 dark:border-violet-800/50">
                            {aiResult.nota}
                          </div>
                          <div>
                            <div className="text-sm font-bold text-slate-800 dark:text-slate-200">Nota da IA</div>
                            <button
                              className="text-xs text-violet-600 dark:text-violet-400 hover:text-violet-700 font-bold mt-1 transition-colors"
                              onClick={() => setGrade(s.name, aiResult.nota)}>
                              Usar nota →
                            </button>
                          </div>
                        </div>
                      )}
                      {/* Feedback */}
                      <div className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 overflow-y-auto max-h-48">
                        <div className="text-sm leading-relaxed prose prose-sm dark:prose-invert max-w-none prose-violet">
                          <ReactMarkdown>{aiResult.feedback}</ReactMarkdown>
                        </div>
                      </div>
                    </div>
                  )}
                  {!aiResult && !aiLoading && !aiError && (
                    <div className="flex flex-col items-center gap-3 py-6 text-slate-400 dark:text-slate-500">
                      <p className="text-sm font-medium">Clique para iniciar a avaliação com IA</p>
                      <button className="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-sm font-bold transition-colors shadow-sm flex items-center gap-2" onClick={handleAiEvaluate}>
                        🤖 Avaliar com IA
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* ─── Errors Tab ─── */}
              {drawerTab === 'errors' && (
                <>
                  {!aiResult ? (
                    <div className="flex flex-col items-center gap-3 py-6 text-slate-400 dark:text-slate-500">
                      <p className="text-sm font-medium">Execute a avaliação IA para detectar erros</p>
                      {hasAI && (
                        <button className="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-sm font-bold transition-colors shadow-sm flex items-center gap-2" onClick={() => setDrawerTab('ai')}>
                          🤖 Avaliar com IA
                        </button>
                      )}
                    </div>
                  ) : aiResult.errors.length === 0 ? (
                    <div className="flex items-center gap-3 py-6 justify-center text-emerald-600 dark:text-emerald-500">
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                        <polyline points="22 4 12 14.01 9 11.01" />
                      </svg>
                      <p className="text-sm font-bold">Nenhum erro detectado! 🎉</p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3 max-w-4xl mx-auto w-full">
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                        {aiResult.errors.length} problema(s) encontrado(s) — clique para abrir o arquivo no editor
                      </div>
                      {aiResult.errors.map((err, i) => (
                        <div
                          key={i}
                          className={`bg-white dark:bg-slate-900 rounded-lg overflow-hidden border ${
                            err.severity === 'error' ? 'border-rose-200 dark:border-rose-800/50 ring-1 ring-rose-500/10' :
                            err.severity === 'warning' ? 'border-amber-200 dark:border-amber-800/50 ring-1 ring-amber-500/10' : 'border-sky-200 dark:border-sky-800/50 ring-1 ring-sky-500/10'
                          } p-3 cursor-pointer hover:shadow-md transition-all group`}
                          onClick={() => openInEditor(err.file)}
                        >
                          <div className="flex items-start gap-3">
                            <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                              err.severity === 'error' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-400' :
                              err.severity === 'warning' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-400' : 'bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-400'
                            }`}>
                              {err.severity === 'error' ? '✕' : err.severity === 'warning' ? '⚠' : 'ℹ'}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className={`text-xs font-bold ${
                                err.severity === 'error' ? 'text-rose-800 dark:text-rose-300' :
                                err.severity === 'warning' ? 'text-amber-800 dark:text-amber-300' : 'text-sky-800 dark:text-sky-300'
                              }`}>{err.message}</p>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2">
                                <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">{err.file}</span>
                                {err.line && <span className="font-medium opacity-80">linha {err.line}</span>}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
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
function MobilePlagiarismTab({ student, results, students, onOpenStudent }) {
  const { confirmPlagiarism, getGrading } = useGrading();
  const [compare, setCompare] = useState(null); // { key, otherName, mine, theirs }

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
          <h3 className="font-bold text-lg text-slate-800 dark:text-slate-200">Nenhuma suspeita de plágio</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs mt-1">O código deste projeto não apresentou similaridade significativa com outros alunos.</p>
        </div>
      </div>
    );
  }

  const contentOf = (name, path) =>
    students.find(st => st.name === name)?.files.find(f => f.relativePath === path)?.content || '';

  return (
    <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
      <div className="flex items-center gap-2 text-amber-600 dark:text-amber-500 font-bold text-sm bg-amber-50 dark:bg-amber-900/20 p-3 rounded-lg border border-amber-200 dark:border-amber-800/50 self-start">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
        {results.filter(r => r.isSuspect).length} par(es) suspeito(s)
        <span className="font-medium text-xs text-amber-700/80 dark:text-amber-400/80">— trechos comuns à turma (template, código da aula) são ignorados</span>
      </div>

      <div className="flex flex-col gap-4">
        {results.map((pair) => {
          const isA = pair.studentA === student.name;
          const otherName = isA ? pair.studentB : pair.studentA;
          const key = `${pair.studentA}|${pair.studentB}`;
          const orient = m => (isA ? { mine: m.fileA, theirs: m.fileB } : { mine: m.fileB, theirs: m.fileA });

          const identical = pair.identicalFiles.map(orient);
          const isIdentical = r => identical.some(id => id.mine === r.mine && id.theirs === r.theirs);
          const rows = pair.fileMatches.map(m => ({ ...orient(m), similarity: m.similarity }));
          for (const id of identical) {
            if (!rows.some(r => r.mine === id.mine && r.theirs === id.theirs)) rows.unshift({ ...id, similarity: 100 });
          }

          const gA = getGrading(pair.studentA);
          const gB = getGrading(pair.studentB);
          const isConfirmed = gA.plagio && gB.plagio;
          const isComparing = compare?.key === key;

          return (
            <div key={key} className={`bg-white dark:bg-slate-900 rounded-xl overflow-hidden border ${pair.isSuspect ? 'border-amber-400 dark:border-amber-500 shadow-md ring-1 ring-amber-400/20' : 'border-slate-200 dark:border-slate-800 opacity-80'}`}>
              <div className="p-5 flex flex-col gap-4">
                {/* Header */}
                <div className="flex justify-between items-start gap-3 flex-wrap">
                  <div>
                    <span className="font-bold text-base text-slate-800 dark:text-slate-100">{otherName}</span>
                    <div className="flex gap-2 mt-2 flex-wrap items-center">
                      <span className={`px-2 py-0.5 rounded text-xs font-bold border ${pair.similarity >= 80 ? 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-900/50 dark:text-rose-300 dark:border-rose-800' : pair.similarity >= 60 ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-800' : 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-800'}`}>
                        {pair.similarity}% similar
                      </span>
                      {identical.length > 0 && (
                        <span className="px-2 py-0.5 rounded text-xs font-semibold border bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-900/30 dark:text-rose-400 dark:border-rose-800">{identical.length} arquivo(s) idêntico(s)</span>
                      )}
                      {pair.isSuspect && <span className="px-2 py-0.5 rounded text-xs font-bold border bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/50 dark:text-amber-400 dark:border-amber-700 animate-pulse">⚠ Suspeito</span>}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0 flex-wrap">
                    <button
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border ${isConfirmed ? 'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-900/30 dark:text-rose-400 dark:border-rose-800 cursor-default' : 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600'}`}
                      disabled={isConfirmed}
                      onClick={() => confirmPlagiarism(pair.studentA, pair.studentB)}
                      title={isConfirmed ? 'Plágio já confirmado' : 'Confirmar plágio e aplicar nota 20 para ambos'}
                    >
                      {isConfirmed ? '✓ Plágio Confirmado' : '⚠ Confirmar Plágio'}
                    </button>
                    <button
                      className="px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      onClick={() => onOpenStudent(otherName)}
                      title={`Abrir o projeto de ${otherName}`}
                    >
                      Ver projeto →
                    </button>
                  </div>
                </div>

                {/* File matches */}
                {rows.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Arquivos parecidos — clique para comparar</span>
                    {rows.map(r => {
                      const isSelected = isComparing && compare.mine === r.mine && compare.theirs === r.theirs;
                      return (
                        <button
                          key={`${r.mine}|${r.theirs}`}
                          className={`flex items-center gap-3 px-3 py-1.5 rounded-lg text-left text-xs font-mono transition-colors border ${isSelected ? 'bg-violet-50 dark:bg-violet-900/30 border-violet-300 dark:border-violet-700' : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                          onClick={() => setCompare(isSelected ? null : { key, otherName, mine: r.mine, theirs: r.theirs })}
                        >
                          <span className="truncate flex-1 text-slate-700 dark:text-slate-300">{r.mine}</span>
                          <span className="text-slate-400">↔</span>
                          <span className="truncate flex-1 text-slate-700 dark:text-slate-300">{r.theirs}</span>
                          <span className={`shrink-0 px-1.5 py-0.5 rounded font-sans font-bold ${isIdentical(r) ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                            {isIdentical(r) ? 'idêntico' : `${r.similarity}%`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Side-by-side code */}
                {isComparing && (
                  <div className="grid grid-cols-2 gap-px bg-[#2d2d2d] rounded-lg overflow-hidden border border-[#2d2d2d]">
                    {[
                      { label: student.name, path: compare.mine, content: contentOf(student.name, compare.mine) },
                      { label: otherName, path: compare.theirs, content: contentOf(otherName, compare.theirs) },
                    ].map(side => (
                      <div key={side.label} className="flex flex-col min-w-0 bg-[#1e1e1e]">
                        <div className="px-4 py-2 text-xs font-bold text-slate-300 bg-[#252526] border-b border-[#2d2d2d] flex justify-between items-center gap-2">
                          <span className="truncate">{side.label}</span>
                          <span className="opacity-70 font-mono bg-[#37373d] px-2 py-0.5 rounded truncate">{side.path}</span>
                        </div>
                        <div className="overflow-auto max-h-[28rem]">
                          <SyntaxHighlighter language={detectLang(side.path)} style={vscDarkPlus} showLineNumbers wrapLines customStyle={CODE_STYLE} lineNumberStyle={LINE_NUM_STYLE}>
                            {side.content || '// Arquivo vazio'}
                          </SyntaxHighlighter>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── AI analysis sub-component (integridade + avaliação) ───
const PROB_STYLE = {
  alta: { label: 'Alta', cls: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-900/50 dark:text-rose-300 dark:border-rose-700' },
  media: { label: 'Média', cls: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-700' },
  baixa: { label: 'Baixa', cls: 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-900/50 dark:text-sky-300 dark:border-sky-700' },
  improvavel: { label: 'Improvável', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-700' },
  sem_dados: { label: 'Sem dados', cls: 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700' },
};

function ProbBadge({ value }) {
  const st = PROB_STYLE[value] || PROB_STYLE.sem_dados;
  return <span className={`px-2 py-0.5 rounded text-xs font-bold border ${st.cls}`}>{st.label}</span>;
}

function MobileAiTab({
  student, integrity, loading, error, onAnalyze,
  evaluation, evalLoading, evalError, onEvaluate, onUseGrade,
  onOpenFile, onOpenPlagiarism,
}) {
  return (
    <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
      {/* Barra de ações */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/50 px-3 py-1.5 rounded-lg">
          🔒 Somente leitura: a IA só lê o código e não altera nada do que o aluno entregou.
        </div>
        <div className="ml-auto flex items-center gap-3">
          <AIProviderSelect />
          <button
            className="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-sm font-bold transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={onAnalyze}
            disabled={loading}
          >
            {loading ? 'Analisando...' : integrity ? '↻ Analisar de novo' : '🔎 Analisar plágio e uso de IA'}
          </button>
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-4 py-6 justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-violet-600"></div>
          <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">Lendo o projeto de {student.name}... (pode levar até 1 minuto)</p>
        </div>
      )}

      {error && !loading && (
        <div className="p-4 bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-300 rounded-xl border border-rose-200 dark:border-rose-800/50 text-sm font-semibold">
          {error}
        </div>
      )}

      {!integrity && !loading && !error && (
        <div className="flex flex-col items-center gap-2 py-8 text-slate-400 dark:text-slate-500 text-center">
          <span className="text-3xl">🔎</span>
          <p className="text-sm font-medium max-w-md">
            A IA procura indícios de código gerado por IA e compara o projeto com os colegas apontados na aba Plágio.
            O resultado é um indício para você revisar, não uma prova.
          </p>
        </div>
      )}

      {integrity && !loading && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Código gerado por IA */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-slate-800 dark:text-slate-100">🤖 Código gerado por IA</h3>
                <ProbBadge value={integrity.ia.probabilidade} />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                  <span>Índice estimado</span><span className="font-bold">{integrity.ia.indice}/100</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${integrity.ia.indice >= 70 ? 'bg-rose-500' : integrity.ia.indice >= 40 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                    style={{ width: `${integrity.ia.indice}%` }}
                  />
                </div>
              </div>
              {integrity.ia.resumo && <p className="text-sm text-slate-600 dark:text-slate-300">{integrity.ia.resumo}</p>}
              {integrity.ia.evidencias.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Evidências (clique para abrir o arquivo)</span>
                  {integrity.ia.evidencias.map((ev, i) => (
                    <button
                      key={i}
                      className="text-left p-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-violet-300 dark:hover:border-violet-700 hover:bg-violet-50/50 dark:hover:bg-violet-900/10 transition-colors"
                      onClick={() => onOpenFile(ev.arquivo)}
                    >
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">{ev.arquivo || '?'}</span>
                        {ev.linha && <span>linha {ev.linha}</span>}
                      </div>
                      {ev.trecho && <code className="block mt-1.5 text-xs font-mono text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 rounded truncate">{ev.trecho}</code>}
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">{ev.motivo}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Plágio */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-slate-800 dark:text-slate-100">👥 Plágio entre colegas</h3>
                <ProbBadge value={integrity.plagio.probabilidade} />
              </div>
              {integrity.plagio.resumo && <p className="text-sm text-slate-600 dark:text-slate-300">{integrity.plagio.resumo}</p>}
              {integrity.plagio.evidencias.length > 0 && (
                <div className="flex flex-col gap-2">
                  {integrity.plagio.evidencias.map((ev, i) => (
                    <div key={i} className="p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                        <strong className="text-slate-700 dark:text-slate-200">{ev.outroAluno}</strong>
                        {ev.arquivo && <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">{ev.arquivo}</span>}
                        {ev.arquivoOutro && <><span>↔</span><span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">{ev.arquivoOutro}</span></>}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">{ev.motivo}</p>
                    </div>
                  ))}
                </div>
              )}
              <button className="self-start text-xs font-bold text-violet-600 dark:text-violet-400 hover:underline" onClick={onOpenPlagiarism}>
                Ver comparação lado a lado na aba Plágio →
              </button>
            </div>
          </div>

          {integrity.conclusao && (
            <div className="p-4 rounded-xl bg-violet-50 dark:bg-violet-900/20 border border-violet-200 dark:border-violet-800/50 text-sm text-violet-900 dark:text-violet-200">
              <strong>Conclusão da IA:</strong> {integrity.conclusao}
            </div>
          )}

          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            Analisados: {integrity.arquivosAnalisados.join(', ')}
            {integrity.arquivosOmitidos > 0 && ` (+${integrity.arquivosOmitidos} omitidos por tamanho)`}
          </p>
        </>
      )}

      {/* Avaliação do projeto (nota + feedback) */}
      <div className="border-t border-slate-200 dark:border-slate-800 pt-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-bold text-slate-800 dark:text-slate-100">📝 Avaliação do projeto</h3>
          {!evaluation && (
            <button
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-bold disabled:opacity-50"
              onClick={onEvaluate}
              disabled={evalLoading}
            >
              {evalLoading ? 'Avaliando...' : 'Gerar nota e feedback'}
            </button>
          )}
        </div>
        {evalError && <p className="text-sm text-rose-600 dark:text-rose-400">{evalError}</p>}
        {evaluation && (
          <div className="flex gap-4 flex-col md:flex-row">
            {evaluation.nota != null && (
              <div className="bg-gradient-to-r from-violet-500/10 to-fuchsia-500/10 border border-violet-200 dark:border-violet-800/50 rounded-xl p-4 shrink-0 flex items-center gap-4 self-start">
                <div className="w-14 h-14 rounded-full bg-violet-100 dark:bg-violet-900/50 text-violet-600 dark:text-violet-400 flex items-center justify-center text-xl font-black">
                  {evaluation.nota}
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-200">Nota da IA</div>
                  <button className="text-xs text-violet-600 dark:text-violet-400 font-bold mt-1" onClick={() => onUseGrade(evaluation.nota)}>
                    Usar nota →
                  </button>
                </div>
              </div>
            )}
            <div className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-sm leading-relaxed prose prose-sm dark:prose-invert max-w-none">
              <ReactMarkdown>{evaluation.feedback}</ReactMarkdown>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
