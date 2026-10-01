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

/**
 * Convert student files array into a StackBlitz-compatible files object.
 * Binary files (images/fonts) are skipped — StackBlitz only supports text content.
 * SVG files are included as text.
 */
function buildStackBlitzFiles(files) {
  const sbFiles = {};
  for (const f of files) {
    if (f.isBinary) {
      // SVGs are text-based and can be included
      if (/\.svg$/i.test(f.name)) {
        sbFiles[f.relativePath] = f.content;
      }
      // Other binary files are skipped
    } else {
      sbFiles[f.relativePath] = f.content || '';
    }
  }
  return sbFiles;
}

// ─── File Tree Component ───────────────────────────────────────────────────────
function FileTree({ files, selectedFile, onSelectFile }) {
  // Build a tree from relative paths
  const tree = useMemo(() => {
    const root = {};
    files.forEach(f => {
      // Don't show binary assets in the code tree unless explicitly requested, 
      // but the user wants to see everything like codesandbox. We'll show all.
      const parts = f.relativePath.split('/');
      let current = root;
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (i === parts.length - 1) {
          current[part] = f;
        } else {
          if (!current[part]) current[part] = {};
          current = current[part];
        }
      }
    });
    return root;
  }, [files]);

  const renderTree = (node, path = '', level = 0) => {
    const keys = Object.keys(node).sort((a, b) => {
      const isDirA = !node[a].relativePath;
      const isDirB = !node[b].relativePath;
      if (isDirA && !isDirB) return -1;
      if (!isDirA && isDirB) return 1;
      return a.localeCompare(b);
    });

    return (
      <div className={level > 0 ? "pl-3 border-l border-slate-200 dark:border-slate-800/50 ml-1.5" : ""}>
        {keys.map(key => {
          const item = node[key];
          const isDir = !item.relativePath;
          if (isDir) {
            return (
              <div key={key}>
                <div className="flex items-center gap-1.5 py-1 px-2 text-[0.7rem] font-bold text-slate-600 dark:text-slate-400">
                  <span className="opacity-70 text-[0.8rem]">📁</span>
                  {key}
                </div>
                {renderTree(item, `${path}${key}/`, level + 1)}
              </div>
            );
          } else {
            const isSelected = selectedFile?.relativePath === item.relativePath;
            let icon = '</>';
            if (/\.json$/.test(item.name)) icon = '{}';
            else if (/\.tsx?$/.test(item.name)) icon = 'TS';
            else if (/\.css$/.test(item.name)) icon = '#';
            else if (/\.(png|jpe?g|gif|svg)$/.test(item.name)) icon = '🖼️';

            return (
              <button
                key={key}
                className={`w-full text-left px-2 py-1 text-xs transition-colors flex items-center gap-2 font-medium rounded-md ${
                  isSelected 
                    ? 'bg-violet-100 dark:bg-violet-900/40 text-violet-800 dark:text-violet-300' 
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50'
                }`}
                onClick={() => onSelectFile(item)}
                title={item.relativePath}
              >
                <span className={`opacity-60 font-mono text-[10px] w-4 text-center shrink-0 ${isSelected ? 'text-violet-600 dark:text-violet-400' : ''}`}>
                  {icon}
                </span>
                <span className="truncate">{item.name}</span>
              </button>
            );
          }
        })}
      </div>
    );
  };

  return <div className="p-2">{renderTree(tree)}</div>;
}

/**
 * StackBlitz WebContainer Preview component.
 * Embeds the student's Vite project and runs it in-browser.
 */
function StackBlitzPreview({ student, previewKey }) {
  const containerId = useMemo(() => `sb-preview-${Math.random().toString(36).substr(2, 9)}`, []);
  const vmRef = useRef(null);
  const [status, setStatus] = useState('loading'); // loading | installing | ready | error
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!student || !student.files) return;

    const containerEl = document.getElementById(containerId);
    if (!containerEl) return;

    // Clear previous embed
    containerEl.innerHTML = '';
    
    vmRef.current = null;
    setStatus('loading');
    setError(null);

    let sbFiles = buildStackBlitzFiles(student.files);

    // Normalize paths: if all files are inside a single top-level folder 
    // (e.g. "Projeto/src/App.js"), strip that top-level folder so they sit at the root.
    const filePaths = Object.keys(sbFiles);
    if (filePaths.length > 0) {
      const firstSegment = filePaths[0].split('/')[0];
      // Check if all files start with this segment AND have at least one slash (meaning it's a folder)
      const isWrapped = filePaths.every(p => p.startsWith(`${firstSegment}/`));
      if (isWrapped && firstSegment !== 'src' && firstSegment !== 'public') {
        const unwrapped = {};
        for (const p of filePaths) {
          unwrapped[p.substring(firstSegment.length + 1)] = sbFiles[p];
        }
        sbFiles = unwrapped;
      }
    }

    // Adapt Vite structure to Create-React-App (EngineBlock) structure
    // This avoids WebContainer timeouts caused by browser privacy/cookie restrictions in iframes
    if (sbFiles['index.html']) {
      sbFiles['public/index.html'] = sbFiles['index.html'];
      delete sbFiles['index.html'];
    }
    
    // Fallback: EngineBlock fails if public/index.html is completely missing
    if (!sbFiles['public/index.html']) {
      sbFiles['public/index.html'] = '<!DOCTYPE html><html lang="en"><body><div id="root"></div></body></html>';
    }

    // Rename .jsx to .js and .tsx to .ts to ensure EngineBlock compatibility,
    // strip explicit .jsx/.tsx extensions from import paths,
    // and inject 'import React' because Vite doesn't require it but EngineBlock does.
    const normalizedSbFiles = {};
    for (const [path, content] of Object.entries(sbFiles)) {
      let newPath = path;
      let isJsx = false;
      if (/\.jsx$/i.test(path)) { newPath = path.replace(/\.jsx$/i, '.js'); isJsx = true; }
      else if (/\.tsx$/i.test(path)) { newPath = path.replace(/\.tsx$/i, '.ts'); isJsx = true; }

      if (typeof content === 'string') {
        // Replaces: import App from './App.jsx' -> import App from './App'
        let newContent = content.replace(/(import\s+.*?from\s+['"])([^'"]+)\.jsx?(['"])/g, '$1$2$3');
        
        // EngineBlock (CRA) uses old JSX transform and requires React in scope
        if (isJsx && !newContent.includes('import React')) {
          newContent = `import React from 'react';\n${newContent}`;
        }
        
        normalizedSbFiles[newPath] = newContent;
      } else {
        normalizedSbFiles[newPath] = content;
      }
    }
    sbFiles = normalizedSbFiles;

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

    const embedTimeout = setTimeout(() => {
      setStatus('installing');
    }, 3000);

    sdk.embedProject(
      containerId,
      {
        title: `Projeto: ${student.name}`,
        template: 'create-react-app',
        files: sbFiles,
      },
      {
        view: 'preview',
        hideNavigation: true,
        hideDevTools: true,
        height: '100%',
        terminalHeight: 0,
      }
    ).then((vm) => {
      clearTimeout(embedTimeout);
      vmRef.current = vm;
      setStatus('ready');
    }).catch((err) => {
      clearTimeout(embedTimeout);
      console.error('StackBlitz embed error:', err);
      setError(err.message || 'Erro ao carregar preview');
      setStatus('error');
    });

    return () => {
      clearTimeout(embedTimeout);
      vmRef.current = null;
    };
  }, [student, previewKey]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#1e1e1e] relative">
      {/* Status bar */}
      <div className="px-4 py-2 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${
            status === 'error' ? 'bg-rose-500' :
            status === 'ready' ? 'bg-emerald-500' :
            'bg-amber-500 animate-pulse'
          }`} />
          Preview — {student.name}
        </span>
        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
          {status === 'loading' && '⏳ Iniciando WebContainer...'}
          {status === 'installing' && '📦 Instalando dependências...'}
          {status === 'ready' && '✅ Pronto'}
          {status === 'error' && `❌ ${error}`}
        </span>
      </div>
      {/* StackBlitz embed container */}
      <div id={containerId} className="flex-1 min-h-0 w-full" style={{ height: '100%' }} />
    </div>
  );
}

export default function MobileDetailModal() {
  const {
    selectedMobileStudent, setSelectedMobileStudent,
    mobileStudents, mobileAiEvaluations, addMobileAiEvaluation,
  } = useMobile();
  const { aiEnabled } = useApp();
  const { getGrading, setGrade, setComment, setDupla, allowPairs } = useGrading();

  const [selectedFile, setSelectedFile] = useState(null);
  const [showOnlyImportant, setShowOnlyImportant] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('ai'); // 'ai' | 'errors'
  const [previewKey, setPreviewKey] = useState(0); // Used to force re-mount of StackBlitz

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
      setDrawerOpen(false);
      setPreviewKey(k => k + 1);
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
    if (drawerOpen && drawerTab === 'ai' && hasAI && selectedMobileStudent && !mobileAiEvaluations[selectedMobileStudent.name] && !aiLoading) {
      handleAiEvaluate();
    }
  }, [drawerOpen, drawerTab, aiEnabled, selectedMobileStudent, mobileAiEvaluations, aiLoading, handleAiEvaluate]);

  // File Filtering
  const displayFiles = useMemo(() => {
    if (!selectedMobileStudent) return [];
    const importantTypes = ['app', 'component', 'style'];
    return selectedMobileStudent.files.filter(f => {
      // Hide binaries that are not images/assets
      if (f.isBinary && f.type !== 'asset') return false;
      if (showOnlyImportant && !importantTypes.includes(f.type)) return false;
      return true;
    });
  }, [selectedMobileStudent, showOnlyImportant]);

  if (!selectedMobileStudent) return null;

  const s = selectedMobileStudent;
  const hasAI = aiEnabled && isAIAvailable();
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < mobileStudents.length - 1;
  const aiResult = mobileAiEvaluations[s.name];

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

        {/* Error/Warning chips + drawer toggle */}
        <div className="flex items-center gap-2 flex-wrap px-5 py-2">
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
          <div className="ml-auto flex items-center gap-2">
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

        {/* Body — 3 panels */}
        <div className="flex-1 overflow-hidden min-h-0 flex flex-col relative">
          <div className="flex-1 flex min-h-0">
            {/* ─── File Sidebar (~20%) ─── */}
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
              <div className="flex-1 overflow-y-auto bg-slate-50/50 dark:bg-slate-900/20">
                {displayFiles.length > 0 ? (
                  <FileTree files={displayFiles} selectedFile={selectedFile} onSelectFile={setSelectedFile} />
                ) : (
                  <div className="px-4 py-6 text-xs text-slate-400 dark:text-slate-500 text-center font-medium">
                    Nenhum arquivo encontrado
                  </div>
                )}
              </div>
            </div>

            {/* ─── Code viewer (~40%) ─── */}
            <div className="flex-1 overflow-auto bg-[#1e1e1e] min-h-0 flex flex-col border-r border-slate-700">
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

            {/* ─── StackBlitz Preview (~40%) ─── */}
            <div className="flex-1 flex flex-col min-h-0">
              <StackBlitzPreview student={s} previewKey={previewKey} />
            </div>
          </div>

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
                              onClick={() => handleNotaChange(String(aiResult.nota))}>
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
                        {aiResult.errors.length} problema(s) encontrado(s)
                      </div>
                      {aiResult.errors.map((err, i) => (
                        <div
                          key={i}
                          className={`bg-white dark:bg-slate-900 rounded-lg overflow-hidden border ${
                            err.severity === 'error' ? 'border-rose-200 dark:border-rose-800/50 ring-1 ring-rose-500/10' :
                            err.severity === 'warning' ? 'border-amber-200 dark:border-amber-800/50 ring-1 ring-amber-500/10' : 'border-sky-200 dark:border-sky-800/50 ring-1 ring-sky-500/10'
                          } p-3 cursor-pointer hover:shadow-md transition-all group`}
                          onClick={() => {
                            const file = s.files.find(f => f.relativePath === err.file);
                            if (file) { setSelectedFile(file); setDrawerOpen(false); }
                          }}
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
