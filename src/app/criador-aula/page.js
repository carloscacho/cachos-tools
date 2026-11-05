'use client';

import React, { useState, useMemo, useRef, useCallback } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { useToast } from '@/contexts/ToastContext';
import { useSharedCourses } from '@/hooks/useSharedCourses';
import { Card } from '@/components/ui/Card';
import { CardHeader } from '@/components/ui/CardHeader';
import { ActionCard } from '@/components/ui/ActionCard';
import { BookmarkletLink } from '@/components/ui/BookmarkletLink';
import { SimpleRichEditor, RICH_CONTENT_CLASSES } from '@/components/ui/SimpleRichEditor';
import { CourseTargets } from '@/components/moodle/CourseTargets';
import { SectionPicker } from '@/components/moodle/SectionPicker';
import { extractCourseIds } from '@/utils/moodle';
import {
  generateMoodleCreateScript,
  generateDistributeConsoleScript,
  generateChainBookmarkletScript
} from '@/scripts/moodle-scripts';

function extractYouTubeId(url) {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];
  for (const p of patterns) {
    const match = url.trim().match(p);
    if (match) return match[1];
  }
  return null;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function generateMoodleHTML(videoId, title, contentHtml = '', position = 'below') {
  const titleBlock = `  <h3 style="color:#fafafa;margin-bottom:16px;font-size:1.4em;">${escapeHtml(title)}</h3>`;
  const videoBlock = `  <div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,0.15);">
    <iframe
      src="https://www.youtube.com/embed/${videoId}?rel=0"
      style="position:absolute;top:0;left:0;width:100%;height:100%;border:none;"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowfullscreen>
    </iframe>
  </div>`;
  const textBlock = contentHtml
    ? `  <div style="margin:20px 0;line-height:1.6;color:#ffffff;">${contentHtml}</div>`
    : '';

  const blocks = position === 'above'
    ? [titleBlock, textBlock, videoBlock]
    : [titleBlock, videoBlock, textBlock];

  return `<div style="max-width:800px;margin:0 auto;padding:20px;">
${blocks.filter(Boolean).join('\n')}
</div>`;
}

const STEPS = [
  { id: 1, label: 'Vídeo', icon: '🎬' },
  { id: 2, label: 'Página Moodle', icon: '📄' },
  { id: 3, label: 'Distribuir', icon: '🚀' },
];

export default function CriadorAulaPage() {
  const toast = useToast();
  const [currentStep, setCurrentStep] = useState(1);

  // Step 1
  const [videoUrl, setVideoUrl] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [titleStatus, setTitleStatus] = useState({ state: 'idle' });
  const lastFetchedIdRef = useRef(null);
  const requestRef = useRef(0);

  // Step 2
  const [contentHtml, setContentHtml] = useState('');
  const [contentPosition, setContentPosition] = useState('below');

  // Step 3
  const [targetCourses, setTargetCourses] = useSharedCourses();
  const [targetSection, setTargetSection] = useState(0);

  const videoId = useMemo(() => extractYouTubeId(videoUrl), [videoUrl]);

  const fetchTitle = useCallback((id) => {
    const req = ++requestRef.current;
    setTitleStatus({ state: 'loading' });
    fetch(`/api/youtube-title?id=${encodeURIComponent(id)}`)
      .then(r => r.json().then(d => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (req !== requestRef.current) return;
        if (!ok || !d.title) throw new Error(d.error || 'Título não encontrado');
        setLessonTitle(d.title);
        setTitleStatus({ state: 'ok', author: d.author });
      })
      .catch((err) => {
        if (req !== requestRef.current) return;
        setTitleStatus({ state: 'error', message: err.message });
      });
  }, []);

  const handleUrlChange = (value) => {
    setVideoUrl(value);
    const id = extractYouTubeId(value);
    if (!id) {
      lastFetchedIdRef.current = null;
      requestRef.current++;
      setTitleStatus({ state: 'idle' });
      return;
    }
    if (id !== lastFetchedIdRef.current) {
      lastFetchedIdRef.current = id;
      fetchTitle(id);
    }
  };

  const moodleHTML = useMemo(() => {
    if (!videoId || !lessonTitle.trim()) return '';
    return generateMoodleHTML(videoId, lessonTitle.trim(), contentHtml, contentPosition);
  }, [videoId, lessonTitle, contentHtml, contentPosition]);

  const courseIds = useMemo(() => extractCourseIds(targetCourses), [targetCourses]);

  const bookmarkletUrl = useMemo(() => {
    if (courseIds.length === 0 || !moodleHTML) return '';
    return generateChainBookmarkletScript(courseIds, targetSection, lessonTitle.trim(), moodleHTML);
  }, [courseIds, targetSection, lessonTitle, moodleHTML]);

  const copyHTML = useCallback(() => {
    if (!moodleHTML) return;
    navigator.clipboard.writeText(moodleHTML).then(() => {
      toast.success('HTML copiado! Cole no editor do Moodle (modo HTML </>).');
    }).catch(() => {
      toast.error('Erro ao copiar.');
    });
  }, [moodleHTML, toast]);

  const copyCreateScript = useCallback(() => {
    const script = generateMoodleCreateScript(lessonTitle.trim(), moodleHTML);
    navigator.clipboard.writeText(script).then(() => {
      toast.success('Script copiado! Cole no console do Moodle.');
    }).catch(() => {
      toast.error('Erro ao copiar.');
    });
  }, [lessonTitle, moodleHTML, toast]);

  const copyDistributeScript = useCallback(() => {
    const script = generateDistributeConsoleScript(courseIds, targetSection, lessonTitle.trim(), moodleHTML);
    navigator.clipboard.writeText(script).then(() => {
      toast.success('Script de distribuição copiado!');
    }).catch(() => {
      toast.error('Erro ao copiar.');
    });
  }, [courseIds, targetSection, lessonTitle, moodleHTML, toast]);

  const canProceed = () => {
    if (currentStep === 1) return videoId && lessonTitle.trim();
    if (currentStep === 2) return moodleHTML;
    return true;
  };

  const inputClass = 'w-full p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500';

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PageHeader title="Criador de Aulas" description="Crie recursos de aula no Moodle com vídeos do YouTube" />

      <div className="flex-1 p-6 max-w-4xl mx-auto w-full space-y-8">
        {/* Step indicator */}
        <div className="flex items-center justify-center gap-2 mb-8">
          {STEPS.map((step, i) => (
            <div key={step.id} className="flex items-center gap-2">
              <button
                onClick={() => setCurrentStep(step.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-300
                  ${currentStep === step.id
                    ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/20'
                    : currentStep > step.id
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  }`}
              >
                <span>{step.icon}</span>
                <span className="hidden sm:inline">{step.label}</span>
              </button>
              {i < STEPS.length - 1 && (
                <div className={`w-8 h-0.5 rounded-full transition-colors ${currentStep > step.id ? 'bg-emerald-400' : 'bg-slate-200 dark:bg-slate-700'}`} />
              )}
            </div>
          ))}
        </div>

        {/* Step 1: Video */}
        {currentStep === 1 && (
          <Card>
            <CardHeader icon="🎬" title="Vídeo da Aula" subtitle="Cole o link do YouTube. O título é preenchido automaticamente." />

            <div className="flex flex-col gap-5">
              <div>
                <label className="block text-sm font-medium mb-1 text-slate-700 dark:text-slate-300">Link do YouTube</label>
                <input
                  type="url"
                  autoFocus
                  className={inputClass}
                  placeholder="https://youtu.be/xxxxxxxxx ou https://youtube.com/watch?v=xxxxxxxxx"
                  value={videoUrl}
                  onChange={(e) => handleUrlChange(e.target.value)}
                />
                {videoUrl && !videoId && (
                  <p className="text-xs text-red-500 mt-1">URL do YouTube inválida</p>
                )}
              </div>

              {videoId && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Título da Aula</label>
                    {titleStatus.state === 'error' && (
                      <button type="button" onClick={() => fetchTitle(videoId)} className="text-xs text-blue-600 dark:text-blue-400 hover:underline">
                        Tentar buscar de novo
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    className={inputClass}
                    placeholder={titleStatus.state === 'loading' ? 'Buscando título no YouTube...' : 'Ex: Aula 05 - Navegação com React Navigation'}
                    value={lessonTitle}
                    onChange={(e) => setLessonTitle(e.target.value)}
                  />
                  <p className={`text-xs mt-1 ${titleStatus.state === 'error' ? 'text-amber-600' : 'text-slate-500'}`}>
                    {titleStatus.state === 'loading' && '⏳ Buscando título no YouTube...'}
                    {titleStatus.state === 'ok' && `✓ Título do YouTube${titleStatus.author ? ` (canal ${titleStatus.author})` : ''}. Você pode editar.`}
                    {titleStatus.state === 'error' && `Não consegui buscar o título (${titleStatus.message}). Digite manualmente.`}
                  </p>
                </div>
              )}

              {videoId && (
                <div>
                  <label className="block text-sm font-medium mb-1 text-slate-700 dark:text-slate-300">Preview</label>
                  <div className="rounded-xl overflow-hidden shadow-lg aspect-video bg-black">
                    <iframe
                      src={`https://www.youtube.com/embed/${videoId}?rel=0`}
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end mt-6">
              <button
                onClick={() => setCurrentStep(2)}
                disabled={!canProceed()}
                className="px-6 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                Próximo
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
              </button>
            </div>
          </Card>
        )}

        {/* Step 2: Moodle Page */}
        {currentStep === 2 && (
          <div className="space-y-6">
            <Card>
              <CardHeader icon="✍️" title="Conteúdo da Aula" subtitle="Escreva orientações, links ou tarefas. O texto entra na página junto com o vídeo." />
              <SimpleRichEditor
                value={contentHtml}
                onChange={setContentHtml}
                placeholder="Ex: Assista ao vídeo e depois faça a atividade da semana..."
              />
              <div className="flex items-center gap-4 mt-3 text-sm text-slate-600 dark:text-slate-300">
                <span className="font-medium">Posição do texto:</span>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name="contentPosition" checked={contentPosition === 'below'} onChange={() => setContentPosition('below')} />
                  Abaixo do vídeo
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name="contentPosition" checked={contentPosition === 'above'} onChange={() => setContentPosition('above')} />
                  Acima do vídeo
                </label>
              </div>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">HTML Gerado</h3>
                  <button onClick={copyHTML} className="px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                    Copiar HTML
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                  Já vai embutido nos scripts. Copie só se quiser colar manualmente no editor do Moodle (ícone <code>&lt;/&gt;</code>).
                </p>
                <pre className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs overflow-auto max-h-80 font-mono text-slate-800 dark:text-slate-200">
                  <code>{moodleHTML}</code>
                </pre>
              </Card>

              <Card>
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-2">Preview da Página</h3>
                <div
                  className={`max-w-none text-sm ${RICH_CONTENT_CLASSES}`}
                  dangerouslySetInnerHTML={{ __html: moodleHTML }}
                />
              </Card>
            </div>

            {/* <Card>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Script auxiliar para console</h4>
                <button onClick={copyCreateScript} disabled={!moodleHTML} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg text-sm transition-colors flex items-center gap-2 disabled:opacity-50">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                  Copiar Script
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Execute no console da página inicial de um curso para criar a aula nele (seção 0). Para vários cursos, use a etapa 3.
              </p>
            </Card> */}

            <div className="flex justify-between mt-6">
              <button onClick={() => setCurrentStep(1)} className="px-6 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-medium transition-colors flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
                Voltar
              </button>
              <button
                onClick={() => setCurrentStep(3)}
                disabled={!canProceed()}
                className="px-6 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                Próximo
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Distribute */}
        {currentStep === 3 && (
          <div className="space-y-6">
            <Card>
              <CardHeader
                icon="🎯"
                title="Distribuir para outras disciplinas"
                subtitle="Crie a aula automaticamente em múltiplos cursos do Moodle simultaneamente."
              />

              <div className="space-y-6">
                <CourseTargets value={targetCourses} onChange={setTargetCourses} courseIds={courseIds} />
                <SectionPicker value={targetSection} onChange={setTargetSection} />
              </div>
            </Card>

            <Card>
              <CardHeader icon="🚀" title="Executar Distribuição" />
              {!moodleHTML && (
                <p className="text-sm text-amber-600 mb-4">Volte à etapa 1 e informe o vídeo e o título.</p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <BookmarkletLink
                  icon="⭐"
                  title="Favorito de Distribuição"
                  description="Arraste para a barra de favoritos"
                  color="blue"
                  bookmarkletUrl={bookmarkletUrl}
                  disabled={!bookmarkletUrl}
                />

                <ActionCard
                  icon="💻"
                  title="Script de Console"
                  description="Clique para copiar o código (F12)"
                  color="indigo"
                  onClick={copyDistributeScript}
                  disabled={courseIds.length === 0 || !moodleHTML}
                />
              </div>
            </Card>

            <div className="flex justify-between mt-6">
              <button onClick={() => setCurrentStep(2)} className="px-6 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-medium transition-colors flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
                Voltar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
