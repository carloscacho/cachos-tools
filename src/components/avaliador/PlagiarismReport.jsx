'use client';

import { useState, useRef, useCallback } from 'react';
import { useApp } from '@/contexts/AppContext';
import { useGrading } from '@/contexts/GradingContext';
import { checkPlagiarismWithAI, isAIAvailable } from '@/utils/aiClient';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import ReactMarkdown from 'react-markdown';

const CODE_STYLE = {
  margin: 0, borderRadius: 0, fontSize: '.78rem',
  lineHeight: '1.5', background: '#1e1e1e',
};
const LINE_NUM_STYLE = { color: '#555', minWidth: '2.5em', paddingRight: '1em' };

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

export default function PlagiarismReport({ student }) {
  const { plagiarismResults, aiEnabled, aiPlagiarism, addAiPlagiarism, students, gabaritoCSS, gabaritoJS } = useApp();
  const { confirmPlagiarism, getGrading } = useGrading();

  const [loadingKey, setLoadingKey] = useState(null);
  const [error, setError] = useState(null);
  const [expandedPair, setExpandedPair] = useState(null);
  const [compareMode, setCompareMode] = useState('preview');
  const [codeType, setCodeType] = useState('html');

  // Synced scrolling refs for plagiarism code comparison
  const plagLeftRef = useRef(null);
  const plagRightRef = useRef(null);
  const isSyncing = useRef(false);

  const handlePlagSyncScroll = useCallback((source) => {
    if (isSyncing.current) return;
    isSyncing.current = true;
    const target = source === 'left' ? plagRightRef.current : plagLeftRef.current;
    const src = source === 'left' ? plagLeftRef.current : plagRightRef.current;
    if (target && src) {
      target.scrollTop = src.scrollTop;
      target.scrollLeft = src.scrollLeft;
    }
    requestAnimationFrame(() => { isSyncing.current = false; });
  }, []);

  const myResults = plagiarismResults.filter(
    r => r.studentA === student.name || r.studentB === student.name
  );

  const handleAiCheck = async (pair) => {
    const key = `${pair.studentA}|${pair.studentB}`;
    if (aiPlagiarism[key]) return;
    setLoadingKey(key); setError(null);
    try {
      const studA = students[pair.indexA];
      const studB = students[pair.indexB];
      const result = await checkPlagiarismWithAI(studA.html, studB.html, pair.studentA, pair.studentB, pair.similarity, pair.sharedErrors);
      addAiPlagiarism(key, result);
    } catch (err) { setError(err.message); }
    finally { setLoadingKey(null); }
  };

  const getCode = (stud, type) => {
    if (type === 'html') return stud.html || '';
    if (type === 'css') return stud.css || '';
    if (type === 'js') return stud.js || '';
    return '';
  };

  const langFor = (t) => t === 'css' ? 'css' : t === 'js' ? 'javascript' : 'html';

  if (myResults.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-success">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
        <h3 className="font-semibold">Nenhuma suspeita de plágio</h3>
        <p className="text-sm text-base-content/50 max-w-xs text-center">Este aluno não apresentou similaridade significativa com outros trabalhos.</p>
      </div>
    );
  }

  return (
    <div className="overflow-y-auto p-5 flex flex-col gap-4">
      <div className="flex items-center gap-2 text-warning font-semibold text-sm">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
        {myResults.filter(r => r.isSuspect).length} par(es) suspeito(s)
      </div>

      {myResults.map((pair, idx) => {
        const otherName = pair.studentA === student.name ? pair.studentB : pair.studentA;
        const otherIndex = pair.studentA === student.name ? pair.indexB : pair.indexA;
        const otherStudent = students[otherIndex];
        const key = `${pair.studentA}|${pair.studentB}`;
        const hasAiResult = aiPlagiarism[key];
        const isLoading = loadingKey === key;
        const isExpanded = expandedPair === idx;

        // Available code types for comparison
        const availableTypes = [];
        if (student.html || otherStudent?.html) availableTypes.push({ key: 'html', label: 'HTML' });
        if (student.css || otherStudent?.css) availableTypes.push({ key: 'css', label: 'CSS' });
        if (student.js || otherStudent?.js) availableTypes.push({ key: 'js', label: 'JS' });

        return (
          <div key={idx} className={`bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border ${pair.isSuspect ? 'border-amber-300 dark:border-amber-700/50 shadow-sm ring-1 ring-amber-500/10' : 'border-slate-200 dark:border-slate-800 opacity-80'}`}>
            <div className="p-5 flex flex-col gap-4">
              {/* Pair header */}
              <div className="flex justify-between items-start gap-4 flex-wrap">
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-100">{otherName}</span>
                  <div className="flex gap-2 mt-2 flex-wrap items-center">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${pair.similarity >= 80 ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-400' : pair.similarity >= 60 ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-400' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-400'}`}>
                      {pair.similarity}% similar
                    </span>
                    {pair.sharedErrors.length > 0 && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/30 uppercase tracking-wider">{pair.sharedErrors.length} erro(s) em comum</span>
                    )}
                    {pair.isSuspect && <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg> Suspeito</span>}
                  </div>
                </div>
                <div className="flex gap-2 shrink-0 flex-wrap items-center">
                  {/* Confirmar Plágio button */}
                  {(() => {
                    const gA = getGrading(pair.studentA);
                    const gB = getGrading(pair.studentB);
                    const isConfirmed = gA.plagio && gB.plagio;
                    return (
                      <button
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${isConfirmed ? 'bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/50 cursor-default' : 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm'}`}
                        disabled={isConfirmed}
                        onClick={() => confirmPlagiarism(pair.studentA, pair.studentB)}
                        title={isConfirmed ? 'Plágio já confirmado' : 'Confirmar plágio e aplicar nota 20 para ambos'}
                      >
                        {isConfirmed ? '✓ Plágio Confirmado' : '⚠ Confirmar Plágio'}
                      </button>
                    );
                  })()}
                  <button className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors" onClick={() => setExpandedPair(isExpanded ? null : idx)}>
                    {isExpanded ? '▲ Ocultar' : '▼ Comparar'}
                  </button>
                  {aiEnabled && isAIAvailable() && !hasAiResult && (
                    <button className="px-3 py-1.5 rounded-lg text-xs font-bold bg-violet-100 hover:bg-violet-200 dark:bg-violet-900/50 dark:hover:bg-violet-900/70 text-violet-700 dark:text-violet-300 transition-colors flex items-center gap-1.5" disabled={isLoading} onClick={() => handleAiCheck(pair)}>
                      {isLoading ? <><div className="w-3 h-3 rounded-full border-2 border-violet-500 border-b-transparent animate-spin" /> Analisando...</> : '🤖 IA'}
                    </button>
                  )}
                </div>
              </div>

              {/* Shared errors */}
              {pair.sharedErrors.length > 0 && (
                <div className="bg-error/5 border border-error/10 rounded-lg p-3">
                  <div className="text-xs font-semibold text-error mb-2">Tags inválidas em comum:</div>
                  {pair.sharedErrors.map((err, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs text-base-content/60 py-0.5">
                      <code className="bg-error/10 text-error px-1.5 py-0.5 rounded text-xs font-mono">&lt;{err.tag}&gt;</code>
                      <span>profundidade {err.depth}, posição ~{err.posA}/{err.posB}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* ─── Expanded Comparison ─── */}
              {isExpanded && otherStudent && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden animate-[fadeIn_.2s_ease] mt-2">
                  {/* Mode tabs: Preview | Código */}
                  <div className="flex items-center bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 px-4">
                    <div className="flex gap-4 flex-1">
                      <button className={`py-3 text-sm font-bold border-b-2 transition-colors ${compareMode === 'preview' ? 'border-violet-500 text-violet-600 dark:text-violet-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'}`} onClick={() => setCompareMode('preview')}>Preview</button>
                      <button className={`py-3 text-sm font-bold border-b-2 transition-colors ${compareMode === 'code' ? 'border-violet-500 text-violet-600 dark:text-violet-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'}`} onClick={() => setCompareMode('code')}>Código</button>
                    </div>
                    {/* File type selector (visible in code mode) */}
                    {compareMode === 'code' && availableTypes.length > 1 && (
                      <div className="flex gap-2">
                        {availableTypes.map(t => (
                          <button key={t.key}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${codeType === t.key ? 'bg-violet-600 text-white shadow-sm' : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'}`}
                            onClick={() => setCodeType(t.key)}>{t.label}</button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Preview mode: full preview with CSS+JS */}
                  {compareMode === 'preview' && (
                    <div className="grid grid-cols-2 gap-px bg-base-300 h-[450px]">
                      <div className="bg-base-100 flex flex-col">
                        <div className="px-3 py-1.5 text-[0.7rem] font-semibold text-base-content/40 bg-base-200 uppercase border-b border-base-300">{student.name}</div>
                        <iframe
                          className="flex-1 border-none bg-white w-full"
                          srcDoc={buildFullPreview(student.html, student.css, student.js)}
                          sandbox="allow-scripts"
                          title={student.name}
                        />
                      </div>
                      <div className="bg-base-100 flex flex-col">
                        <div className="px-3 py-1.5 text-[0.7rem] font-semibold text-base-content/40 bg-base-200 uppercase border-b border-base-300">{otherName}</div>
                        <iframe
                          className="flex-1 border-none bg-white w-full"
                          srcDoc={buildFullPreview(otherStudent.html, otherStudent.css, otherStudent.js)}
                          sandbox="allow-scripts"
                          title={otherName}
                        />
                      </div>
                    </div>
                  )}

                  {/* Code mode: selected file type with synced scrolling */}
                  {compareMode === 'code' && (
                    <div className="grid grid-cols-2 gap-px bg-base-300 h-[450px]">
                      <div className="bg-base-100 flex flex-col min-h-0 overflow-hidden">
                        <div className="px-3 py-1.5 text-[0.7rem] font-semibold text-base-content/40 bg-base-200 uppercase border-b border-base-300 shrink-0">
                          {student.name} — {codeType.toUpperCase()}
                        </div>
                        <div
                          ref={plagLeftRef}
                          className="flex-1 min-h-0 overflow-auto bg-[#1e1e1e]"
                          onScroll={() => handlePlagSyncScroll('left')}
                        >
                          <SyntaxHighlighter language={langFor(codeType)} style={vscDarkPlus} showLineNumbers wrapLines customStyle={CODE_STYLE} lineNumberStyle={LINE_NUM_STYLE}>
                            {getCode(student, codeType) || `<!-- Sem ${codeType.toUpperCase()} -->`}
                          </SyntaxHighlighter>
                        </div>
                      </div>
                      <div className="bg-base-100 flex flex-col min-h-0 overflow-hidden">
                        <div className="px-3 py-1.5 text-[0.7rem] font-semibold text-base-content/40 bg-base-200 uppercase border-b border-base-300 shrink-0">
                          {otherName} — {codeType.toUpperCase()}
                        </div>
                        <div
                          ref={plagRightRef}
                          className="flex-1 min-h-0 overflow-auto bg-[#1e1e1e]"
                          onScroll={() => handlePlagSyncScroll('right')}
                        >
                          <SyntaxHighlighter language={langFor(codeType)} style={vscDarkPlus} showLineNumbers wrapLines customStyle={CODE_STYLE} lineNumberStyle={LINE_NUM_STYLE}>
                            {getCode(otherStudent, codeType) || `<!-- Sem ${codeType.toUpperCase()} -->`}
                          </SyntaxHighlighter>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* AI result */}
              {hasAiResult && (
                <div className="bg-primary/5 border border-primary/15 rounded-lg overflow-hidden">
                  <div className="px-4 py-2 bg-primary/10 border-b border-primary/10 flex items-center gap-2 text-primary text-xs font-semibold">🤖 Análise de IA</div>
                  <div className="p-4 text-sm leading-relaxed prose prose-sm prose-invert max-w-none">
                    <ReactMarkdown>{aiPlagiarism[key]}</ReactMarkdown>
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
