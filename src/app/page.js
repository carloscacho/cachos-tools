'use client';

import Link from 'next/link';
import PageHeader from '@/components/layout/PageHeader';

const TOOLS = [
  {
    href: '/avaliador',
    title: 'Avaliador WEB',
    description: 'Avaliação automática de atividades HTML, CSS e JavaScript com detecção de plágio e IA.',
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" />
      </svg>
    ),
    gradient: 'from-indigo-500 to-violet-600',
    bgGlow: 'bg-indigo-500/10',
    stats: '3 modos de avaliação',
    badge: null,
  },
  {
    href: '/coletor-notas',
    title: 'Coletor de Notas',
    description: 'Extraia notas dos alunos diretamente da página do Moodle e exporte em CSV ou Excel.',
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" />
      </svg>
    ),
    gradient: 'from-emerald-500 to-teal-600',
    bgGlow: 'bg-emerald-500/10',
    stats: 'CSV & Excel',
    badge: 'Novo',
  },
  {
    href: '/criador-aula',
    title: 'Criador de Aulas',
    description: 'Crie recursos de aula no Moodle com vídeos do YouTube de forma rápida e automatizada.',
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="23 7 16 12 23 17 23 7" /><rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
      </svg>
    ),
    gradient: 'from-rose-500 to-orange-600',
    bgGlow: 'bg-rose-500/10',
    stats: 'YouTube + Moodle',
    badge: 'Novo',
  },
  {
    href: '/vinculador-turmas',
    title: 'Vinculador de Turmas',
    description: 'Crie e gerencie grupos de turmas do Moodle para utilizá-los rapidamente em outras ferramentas.',
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="8.5" cy="7" r="4" /><line x1="20" y1="8" x2="20" y2="14" /><line x1="23" y1="11" x2="17" y2="11" />
      </svg>
    ),
    gradient: 'from-amber-500 to-orange-600',
    bgGlow: 'bg-amber-500/10',
    stats: 'Agrupamento',
    badge: 'Novo',
  },
];

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Bem-vindo ao Cacho's Tools" />

      {/* Hero section */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-500/20 via-violet-500/10 to-base-200 border border-base-300/50 p-8 mb-8">
        <div className="relative z-10">
          <h2 className="text-3xl font-bold mb-2">
            Olá, Professor! 👋
          </h2>
          <p className="text-base-content/60 max-w-lg">
            Selecione uma ferramenta abaixo para começar. Tudo feito para economizar seu tempo e facilitar o dia a dia.
          </p>
        </div>
        {/* Decorative circles */}
        <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="absolute -right-8 -bottom-8 w-48 h-48 rounded-full bg-violet-500/10 blur-3xl" />
      </div>

      {/* Tools grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {TOOLS.map((tool) => (
          <Link
            key={tool.href}
            href={tool.href}
            className="group relative overflow-hidden rounded-2xl border border-base-300/50 bg-base-200/50 
                       hover:border-base-300 hover:shadow-xl hover:shadow-base-content/5
                       transition-all duration-300 hover:-translate-y-1"
          >
            {/* Glow background */}
            <div className={`absolute inset-0 ${tool.bgGlow} opacity-0 group-hover:opacity-100 transition-opacity duration-500`} />
            
            <div className="relative p-6">
              {/* Badge */}
              {tool.badge && (
                <span className={`absolute top-4 right-4 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider 
                                  rounded-full bg-gradient-to-r ${tool.gradient} text-white shadow-lg`}>
                  {tool.badge}
                </span>
              )}

              {/* Icon */}
              <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${tool.gradient} 
                              flex items-center justify-center text-white shadow-lg mb-5
                              group-hover:scale-110 group-hover:shadow-xl transition-all duration-300`}>
                {tool.icon}
              </div>

              {/* Content */}
              <h3 className="text-lg font-bold mb-2 group-hover:text-base-content transition-colors">
                {tool.title}
              </h3>
              <p className="text-sm text-base-content/50 leading-relaxed mb-4">
                {tool.description}
              </p>

              {/* Footer */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-base-content/30 font-medium">{tool.stats}</span>
                <span className={`flex items-center gap-1 text-xs font-semibold bg-gradient-to-r ${tool.gradient} 
                                 bg-clip-text text-transparent group-hover:gap-2 transition-all`}>
                  Abrir
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`bg-gradient-to-r ${tool.gradient} [&>*]:stroke-violet-400`}>
                    <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
                  </svg>
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Quick tips */}
      <div className="mt-8 p-5 rounded-xl border border-base-300/30 bg-base-200/30">
        <div className="flex items-start gap-3">
          <span className="text-lg">💡</span>
          <div>
            <h4 className="text-sm font-semibold mb-1">Dica rápida</h4>
            <p className="text-xs text-base-content/50">
              O <strong>Coletor de Notas</strong> e o <strong>Criador de Aulas</strong> usam scripts que rodam no console do navegador, 
              na página do Moodle. Cada ferramenta tem um botão para copiar o script automaticamente.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
