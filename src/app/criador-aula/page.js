'use client';

import React, { useState, useMemo, useRef, useCallback } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { useToast } from '@/contexts/ToastContext';
import { useSharedCourses } from '@/hooks/useSharedCourses';
import { useCourseGroups } from '@/hooks/useCourseGroups';
import { Card } from '@/components/ui/Card';
import { CardHeader } from '@/components/ui/CardHeader';
import { ActionCard } from '@/components/ui/ActionCard';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { 
  generateMoodleCreateScript, 
  generateDistributeConsoleScript, 
  generateChainBookmarkletScript 
} from '@/scripts/moodle-scripts';

function extractYouTubeId(url) {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];
  for (const p of patterns) {
    const match = url.match(p);
    if (match) return match[1];
  }
  return null;
}

function generateMoodleHTML(videoId, title) {
  return `<div style="max-width:800px;margin:0 auto;padding:20px;">
  <h3 style="color:#1d2939;margin-bottom:16px;font-size:1.4em;">${title}</h3>
  <div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,0.15);">
    <iframe 
      src="https://www.youtube.com/embed/${videoId}?rel=0" 
      style="position:absolute;top:0;left:0;width:100%;height:100%;border:none;" 
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
      allowfullscreen>
    </iframe>
  </div>
</div>`;
}

function extractCourseIds(text) {
  if (!text.trim()) return [];
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const ids = [];
  
  for (const line of lines) {
    const urlMatch = line.match(/[?&]id=(\d+)/);
    if (urlMatch) {
      ids.push(urlMatch[1]);
      continue;
    }
    const numMatch = line.match(/^(\d+)$/);
    if (numMatch) {
      ids.push(numMatch[1]);
      continue;
    }
    const anyNum = line.match(/(\d{3,})/);
    if (anyNum) {
      ids.push(anyNum[1]);
    }
  }
  
  return [...new Set(ids)];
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

  // Step 3
  const [targetCourses, setTargetCourses] = useSharedCourses();
  const [targetSection, setTargetSection] = useState(0);
  const { groups, mounted } = useCourseGroups();

  const handleGroupSelect = (e) => {
    const groupId = e.target.value;
    if (!groupId) return;
    const group = groups.find(g => g.id === groupId);
    if (group) {
      setTargetCourses(group.courses.join('\n'));
      toast.success(`Grupo "${group.name}" carregado!`);
    }
  };

  const videoId = useMemo(() => extractYouTubeId(videoUrl), [videoUrl]);
  const moodleHTML = useMemo(() => {
    if (!videoId || !lessonTitle) return '';
    return generateMoodleHTML(videoId, lessonTitle);
  }, [videoId, lessonTitle]);

  const courseIds = useMemo(() => extractCourseIds(targetCourses), [targetCourses]);

  const distributeBookmarkletUrl = useMemo(() => {
    if (courseIds.length === 0 || !moodleHTML || !lessonTitle) return '';
    return generateChainBookmarkletScript(courseIds, targetSection, lessonTitle, moodleHTML);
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
    const script = generateMoodleCreateScript(lessonTitle, moodleHTML);
    navigator.clipboard.writeText(script).then(() => {
      toast.success('Script copiado! Cole no console do Moodle.');
    }).catch(() => {
      toast.error('Erro ao copiar.');
    });
  }, [lessonTitle, moodleHTML, toast]);

  const copyDistributeScript = useCallback(() => {
    const script = generateDistributeConsoleScript(courseIds, targetSection, lessonTitle, moodleHTML);
    navigator.clipboard.writeText(script).then(() => {
      toast.success('Script de distribuição copiado!');
    }).catch(() => {
      toast.error('Erro ao copiar.');
    });
  }, [courseIds, targetSection, lessonTitle, moodleHTML, toast]);

  const bookmarkletUrl = useMemo(() => {
    if (courseIds.length === 0 || !moodleHTML) return '#';
    return generateChainBookmarkletScript(courseIds, targetSection, lessonTitle, moodleHTML);
  }, [courseIds, targetSection, lessonTitle, moodleHTML]);

  const canProceed = () => {
    if (currentStep === 1) return videoId && lessonTitle.trim();
    if (currentStep === 2) return moodleHTML;
    return true;
  };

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
            <CardHeader icon="🎬" title="Informações do Vídeo" subtitle="Cole o link do vídeo do YouTube e defina o título da aula." />

            <div className="flex flex-col gap-5">
              <div>
                <label className="block text-sm font-medium mb-1 text-slate-700 dark:text-slate-300">Título da Aula</label>
                <input
                  type="text"
                  className="w-full p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Ex: Aula 05 - Navegação com React Navigation"
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1 text-slate-700 dark:text-slate-300">Link do YouTube</label>
                <input
                  type="url"
                  className="w-full p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="https://youtu.be/xxxxxxxxx ou https://youtube.com/watch?v=xxxxxxxxx"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                />
                {videoUrl && !videoId && (
                  <p className="text-xs text-red-500 mt-1">URL do YouTube inválida</p>
                )}
              </div>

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
                  Cole este HTML no editor do Moodle clicando no ícone <code>&lt;/&gt;</code> (HTML).
                </p>
                <pre className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs overflow-auto max-h-80 font-mono text-slate-800 dark:text-slate-200">
                  <code>{moodleHTML}</code>
                </pre>
              </Card>

              <Card>
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-4">Preview da Página</h3>
                <div
                  className="prose prose-sm dark:prose-invert max-w-none"
                  dangerouslySetInnerHTML={{ __html: moodleHTML }}
                />
              </Card>
            </div>

            <Card>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Script auxiliar para console</h4>
                <button onClick={copyCreateScript} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg text-sm transition-colors flex items-center gap-2">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                  Copiar Script
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Execute este script no console do Moodle para criar a aula automaticamente.
              </p>
            </Card>

            <div className="flex justify-between mt-6">
              <button onClick={() => setCurrentStep(1)} className="px-6 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-medium transition-colors flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
                Voltar
              </button>
              <button
                onClick={() => setCurrentStep(3)}
                className="px-6 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-lg font-medium transition-colors flex items-center gap-2"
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                        URLs ou IDs dos cursos destino
                      </label>
                      {mounted && groups.length > 0 && (
                        <select 
                          onChange={handleGroupSelect}
                          className="text-xs p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-600 dark:text-slate-300"
                          defaultValue=""
                        >
                          <option value="" disabled>Selecionar Grupo Salvo...</option>
                          {groups.map(g => (
                            <option key={g.id} value={g.id}>{g.name}</option>
                          ))}
                        </select>
                      )}
                    </div>
                    <textarea
                      className="w-full h-32 p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono text-sm resize-none"
                      placeholder={`Cole as URLs ou IDs dos cursos, um por linha. Ex:\nhttps://presencial.ifms.edu.br/course/view.php?id=5560\n5561\n5562`}
                      value={targetCourses}
                      onChange={(e) => setTargetCourses(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1 text-slate-700 dark:text-slate-300">
                      Tópico / Seção de Destino
                    </label>
                    <input
                      type="number"
                      min="0"
                      className="w-full p-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      value={targetSection}
                      onChange={(e) => setTargetSection(parseInt(e.target.value, 10) || 0)}
                    />
                    <p className="text-xs text-slate-500 mt-1">
                      0 = Parte superior do curso (Geral)
                    </p>
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-700 overflow-y-auto max-h-56">
                  <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3 border-b border-slate-200 dark:border-slate-700 pb-2">
                    Cursos Reconhecidos:
                  </h3>
                  {courseIds.length === 0 ? (
                    <div className="text-center py-8 text-slate-400 text-sm">
                      Nenhum curso válido inserido.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {courseIds.map(id => (
                        <span key={id} className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          ID: {id}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader icon="🚀" title="Executar Distribuição" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ActionCard 
                  icon="⭐"
                  title="Favorito de Distribuição"
                  description="Arraste para a barra de favoritos"
                  color="blue"
                  href={bookmarkletUrl}
                  disabled={courseIds.length === 0}
                  isGrab={true}
                />

                <ActionCard 
                  icon="💻"
                  title="Script de Console"
                  description="Clique para copiar o código (F12)"
                  color="indigo"
                  onClick={copyDistributeScript}
                  disabled={courseIds.length === 0}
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
