'use client';

import { useState, useMemo, useCallback } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { useToast } from '@/contexts/ToastContext';

// Script to create a Page resource in Moodle (runs in Moodle course page console)
function generateMoodleCreateScript(title, htmlContent) {
  return `// Cacho's Tools - Criar Página no Moodle
// Execute no console (F12) na página do curso do Moodle, com edição ativada.
// Este script preenche o formulário de criação de recurso "Página".

(function() {
  // 1. Verificar se estamos em modo de edição
  const addActivityLinks = document.querySelectorAll('[data-action="cmEdit"]') || 
                           document.querySelectorAll('.activity-add');
  
  const title = ${JSON.stringify(title)};
  const content = ${JSON.stringify(htmlContent)};
  
  // Copiar dados para clipboard como JSON para uso manual
  const data = JSON.stringify({ title, content });
  navigator.clipboard.writeText(content).then(() => {
    alert('✅ Conteúdo HTML copiado!\\n\\nAgora:\\n1. Clique em "Adicionar atividade ou recurso"\\n2. Selecione "Página"\\n3. Preencha o título: ' + title + '\\n4. No campo de conteúdo, clique no ícone "<>" (HTML) e cole o conteúdo');
  }).catch(() => {
    prompt('Copie o HTML abaixo e cole no editor do Moodle (modo HTML):', content);
  });
})();`;
}

// Script to copy/import a resource to other courses in Moodle
function generateMoodleCopyScript(sourceCourseName) {
  return `// Cacho's Tools - Copiar recurso para outras disciplinas
// Execute no console (F12) na página do Moodle

(function() {
  // Este script ajuda a navegar mais rápido pelo processo de "Reutilizar curso"
  // Instruções:
  // 1. Vá para o curso DESTINO
  // 2. Ative edição
  // 3. Vá em Administração do curso > Reutilizar curso > Importar
  // 4. Selecione o curso ORIGEM: "${sourceCourseName}"
  // 5. Este script desmarca tudo e marca apenas o recurso desejado
  
  // Desmarcar todos os checkboxes de uma vez
  const checkboxes = document.querySelectorAll('input[type="checkbox"]');
  let unchecked = 0;
  checkboxes.forEach(cb => {
    if (cb.checked) {
      cb.checked = false;
      cb.dispatchEvent(new Event('change', { bubbles: true }));
      unchecked++;
    }
  });
  
  if (unchecked > 0) {
    // Criar botão flutuante para facilitar
    const panel = document.createElement('div');
    panel.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:999999;background:linear-gradient(135deg,#f43f5e,#f97316);color:white;padding:16px 20px;border-radius:12px;font-family:system-ui;font-size:13px;box-shadow:0 8px 32px rgba(0,0,0,0.3);max-width:300px;';
    panel.innerHTML = '<strong>✅ ' + unchecked + ' itens desmarcados!</strong><br><small style="opacity:0.85">Agora marque apenas o recurso que deseja copiar e clique em "Próximo".</small>';
    document.body.appendChild(panel);
    setTimeout(() => panel.remove(), 8000);
  } else {
    alert('Nenhum checkbox encontrado. Verifique se está na página correta de importação.');
  }
})();`;
}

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
  const [sourceCourseName, setSourceCourseName] = useState('');

  const videoId = useMemo(() => extractYouTubeId(videoUrl), [videoUrl]);
  const moodleHTML = useMemo(() => {
    if (!videoId || !lessonTitle) return '';
    return generateMoodleHTML(videoId, lessonTitle);
  }, [videoId, lessonTitle]);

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

  const copyCopyScript = useCallback(() => {
    const script = generateMoodleCopyScript(sourceCourseName || 'Curso Origem');
    navigator.clipboard.writeText(script).then(() => {
      toast.success('Script de cópia copiado!');
    }).catch(() => {
      toast.error('Erro ao copiar.');
    });
  }, [sourceCourseName, toast]);

  const canProceed = () => {
    if (currentStep === 1) return videoId && lessonTitle.trim();
    if (currentStep === 2) return moodleHTML;
    return true;
  };

  return (
    <>
      <PageHeader title="Criador de Aulas" subtitle="Crie recursos de aula no Moodle com vídeos do YouTube" />

      {/* Step indicator */}
      <div className="flex items-center justify-center gap-2 mb-8">
        {STEPS.map((step, i) => (
          <div key={step.id} className="flex items-center gap-2">
            <button
              onClick={() => setCurrentStep(step.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-300
                ${currentStep === step.id
                  ? 'bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-lg shadow-rose-500/20'
                  : currentStep > step.id
                    ? 'bg-success/20 text-success'
                    : 'bg-base-200 text-base-content/40'
                }`}
            >
              <span>{step.icon}</span>
              <span className="hidden sm:inline">{step.label}</span>
            </button>
            {i < STEPS.length - 1 && (
              <div className={`w-8 h-0.5 rounded-full transition-colors ${currentStep > step.id ? 'bg-success' : 'bg-base-300'}`} />
            )}
          </div>
        ))}
      </div>

      {/* Step 1: Video */}
      {currentStep === 1 && (
        <div className="max-w-3xl mx-auto">
          <div className="rounded-2xl border border-base-300/50 bg-base-200/30 p-6">
            <h3 className="text-lg font-bold mb-1">Informações do Vídeo</h3>
            <p className="text-sm text-base-content/50 mb-6">
              Cole o link do vídeo do YouTube e defina o título da aula.
            </p>

            <div className="flex flex-col gap-5">
              {/* Title */}
              <div>
                <label className="text-sm font-medium text-base-content/70 mb-1.5 block">Título da Aula</label>
                <input
                  type="text"
                  className="input input-bordered w-full"
                  placeholder="Ex: Aula 05 - Navegação com React Navigation"
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                />
              </div>

              {/* YouTube URL */}
              <div>
                <label className="text-sm font-medium text-base-content/70 mb-1.5 block">Link do YouTube</label>
                <input
                  type="url"
                  className="input input-bordered w-full"
                  placeholder="https://youtu.be/xxxxxxxxx ou https://youtube.com/watch?v=xxxxxxxxx"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                />
                {videoUrl && !videoId && (
                  <p className="text-xs text-error mt-1">URL do YouTube inválida</p>
                )}
              </div>

              {/* Preview */}
              {videoId && (
                <div>
                  <label className="text-sm font-medium text-base-content/70 mb-1.5 block">Preview</label>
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
          </div>

          {/* Future: YouTube Upload */}
          <details className="mt-6">
            <summary className="text-xs text-base-content/30 cursor-pointer hover:text-base-content/50 flex items-center gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
              Futuramente: Upload direto para o YouTube
            </summary>
            <div className="mt-3 p-4 rounded-xl border border-base-300/30 bg-base-200/20 text-xs text-base-content/50 space-y-2">
              <p><strong>Para habilitar o upload direto:</strong></p>
              <ol className="list-decimal list-inside space-y-1">
                <li>Acesse o <a href="https://console.cloud.google.com/" target="_blank" rel="noopener" className="link link-primary">Google Cloud Console</a></li>
                <li>Crie ou selecione um projeto</li>
                <li>Vá em <strong>APIs e Serviços → Biblioteca</strong> e habilite a <strong>YouTube Data API v3</strong></li>
                <li>Vá em <strong>APIs e Serviços → Tela de consentimento OAuth</strong> e configure</li>
                <li>Vá em <strong>APIs e Serviços → Credenciais</strong> e crie um <strong>ID de cliente OAuth 2.0</strong> (tipo: Aplicação Web)</li>
                <li>Adicione <code>http://localhost:3000</code> nas origens autorizadas</li>
                <li>Configure as variáveis no <code>.env.local</code>:
                  <pre className="mt-1 p-2 rounded bg-base-300/50">YOUTUBE_CLIENT_ID=seu_id{'\n'}YOUTUBE_CLIENT_SECRET=seu_secret</pre>
                </li>
              </ol>
              <p className="text-base-content/30 mt-2">
                ⚠️ O upload custa 1.600 unidades de cota (limite diário: 10.000). 
                Vídeos serão configurados automaticamente como <strong>não listados</strong> e <strong>não é para crianças</strong>.
              </p>
            </div>
          </details>

          <div className="flex justify-end mt-6">
            <button
              onClick={() => setCurrentStep(2)}
              disabled={!canProceed()}
              className="btn bg-gradient-to-r from-rose-500 to-orange-500 text-white border-none gap-2 disabled:opacity-40"
            >
              Próximo
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Moodle Page */}
      {currentStep === 2 && (
        <div className="max-w-4xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Generated HTML */}
            <div className="rounded-2xl border border-base-300/50 bg-base-200/30 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold">HTML Gerado</h3>
                <button onClick={copyHTML} className="btn btn-sm bg-gradient-to-r from-rose-500 to-orange-500 text-white border-none gap-2">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                  Copiar HTML
                </button>
              </div>
              <p className="text-xs text-base-content/50 mb-3">
                Cole este HTML no editor do Moodle. No editor, clique no ícone <code>&lt;/&gt;</code> (HTML) e cole o conteúdo.
              </p>
              <pre className="p-4 rounded-xl bg-base-300/50 text-xs overflow-x-auto overflow-y-auto max-h-80 font-mono leading-relaxed">
                <code>{moodleHTML}</code>
              </pre>
            </div>

            {/* Preview */}
            <div className="rounded-2xl border border-base-300/50 bg-white p-6">
              <h3 className="text-lg font-bold text-gray-800 mb-4">Preview da Página</h3>
              <div
                className="prose prose-sm max-w-none"
                dangerouslySetInnerHTML={{ __html: moodleHTML }}
              />
            </div>
          </div>

          {/* Script helper */}
          <div className="mt-6 rounded-xl border border-base-300/50 bg-base-200/30 p-5">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-semibold">Script auxiliar para console</h4>
              <button onClick={copyCreateScript} className="btn btn-xs btn-ghost gap-1">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                Copiar Script
              </button>
            </div>
            <p className="text-xs text-base-content/50">
              Execute este script no console do Moodle para copiar automaticamente o HTML para o clipboard com instruções de colagem.
            </p>
          </div>

          <div className="flex justify-between mt-6">
            <button onClick={() => setCurrentStep(1)} className="btn btn-ghost gap-2">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
              Voltar
            </button>
            <button
              onClick={() => setCurrentStep(3)}
              className="btn bg-gradient-to-r from-rose-500 to-orange-500 text-white border-none gap-2"
            >
              Próximo
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Distribute */}
      {currentStep === 3 && (
        <div className="max-w-3xl mx-auto">
          <div className="rounded-2xl border border-base-300/50 bg-base-200/30 p-6 mb-6">
            <h3 className="text-lg font-bold mb-1">Distribuir para outras disciplinas</h3>
            <p className="text-sm text-base-content/50 mb-6">
              Use o script abaixo para acelerar o processo de &quot;Reutilizar curso&quot; no Moodle. 
              Ele desmarca todos os checkboxes de uma vez, permitindo que você marque apenas o recurso desejado.
            </p>

            <div className="mb-5">
              <label className="text-sm font-medium text-base-content/70 mb-1.5 block">
                Nome do curso de origem (para referência)
              </label>
              <input
                type="text"
                className="input input-bordered w-full"
                placeholder="Ex: Desenvolvimento Mobile - 2024/1"
                value={sourceCourseName}
                onChange={(e) => setSourceCourseName(e.target.value)}
              />
            </div>

            <button onClick={copyCopyScript} className="btn bg-gradient-to-r from-rose-500 to-orange-500 text-white border-none gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              Copiar Script de Distribuição
            </button>
          </div>

          {/* Step-by-step instructions */}
          <div className="rounded-2xl border border-base-300/50 bg-base-200/30 p-6">
            <h4 className="text-base font-bold mb-4">📋 Passo a passo para copiar o recurso</h4>
            <div className="space-y-4">
              {[
                { n: 1, text: 'Vá para o curso DESTINO no Moodle', detail: 'O curso que vai receber a aula.' },
                { n: 2, text: 'Ative o modo de edição', detail: 'Clique na engrenagem → "Ativar edição".' },
                { n: 3, text: 'Vá em Administração do curso → Reutilizar curso → Importar', detail: 'No menu lateral ou no bloco de administração.' },
                { n: 4, text: 'Selecione o curso ORIGEM e clique "Continuar"', detail: `Procure por "${sourceCourseName || 'seu curso de origem'}" na lista.` },
                { n: 5, text: 'Abra o console (F12) e cole o script copiado', detail: 'O script vai desmarcar todos os itens automaticamente.' },
                { n: 6, text: 'Marque APENAS o recurso que deseja copiar', detail: 'Marque o checkbox do recurso de página que você criou.' },
                { n: 7, text: 'Clique em "Próximo" e finalize a importação', detail: 'Revise e confirme.' },
              ].map((step) => (
                <div key={step.n} className="flex gap-3">
                  <span className="w-7 h-7 rounded-full bg-gradient-to-br from-rose-500 to-orange-500 flex items-center justify-center text-white text-xs font-bold shrink-0 mt-0.5">
                    {step.n}
                  </span>
                  <div>
                    <p className="text-sm font-medium">{step.text}</p>
                    <p className="text-xs text-base-content/40">{step.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-between mt-6">
            <button onClick={() => setCurrentStep(2)} className="btn btn-ghost gap-2">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
              Voltar
            </button>
            <button
              onClick={() => {
                setCurrentStep(1);
                setVideoUrl('');
                setLessonTitle('');
                setSourceCourseName('');
                toast.success('Pronto! Você pode criar outra aula.');
              }}
              className="btn btn-success gap-2"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"/></svg>
              Concluir e Criar Nova
            </button>
          </div>
        </div>
      )}
    </>
  );
}
