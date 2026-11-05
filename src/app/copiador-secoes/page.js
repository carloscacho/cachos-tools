'use client';

import { useState, useMemo, useCallback } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { useToast } from '@/contexts/ToastContext';
import { useSharedCourses } from '@/hooks/useSharedCourses';
import { Card } from '@/components/ui/Card';
import { CardHeader } from '@/components/ui/CardHeader';
import { ActionCard } from '@/components/ui/ActionCard';
import { BookmarkletLink } from '@/components/ui/BookmarkletLink';
import { CourseTargets } from '@/components/moodle/CourseTargets';
import { SectionPicker } from '@/components/moodle/SectionPicker';
import { extractCourseIds } from '@/utils/moodle';
import { generateSectionCopierConsoleScript, generateSectionCopierBookmarklet } from '@/scripts/moodle-scripts';

function Toggle({ checked, onChange, title, description }) {
  return (
    <label className="flex items-start gap-3 cursor-pointer">
      <input type="checkbox" className="mt-1 w-4 h-4 accent-blue-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">{title}</span>
        <span className="block text-xs text-slate-500 dark:text-slate-400">{description}</span>
      </span>
    </label>
  );
}

export default function CopiadorSecoesPage() {
  const toast = useToast();
  const [targetCourses, setTargetCourses] = useSharedCourses();
  const [sourceSection, setSourceSection] = useState(1);
  const [sameNumber, setSameNumber] = useState(true);
  const [customTarget, setCustomTarget] = useState(1);
  const [copyName, setCopyName] = useState(true);
  const [copyModules, setCopyModules] = useState(true);

  const targetSection = sameNumber ? sourceSection : customTarget;
  const courseIds = useMemo(() => extractCourseIds(targetCourses), [targetCourses]);
  const nothingToCopy = !copyName && !copyModules;
  const disabled = courseIds.length === 0 || nothingToCopy;

  const opts = useMemo(() => ({ copyName, copyModules }), [copyName, copyModules]);

  const bookmarkletUrl = useMemo(() => {
    if (disabled) return '';
    return generateSectionCopierBookmarklet(courseIds, sourceSection, targetSection, opts);
  }, [disabled, courseIds, sourceSection, targetSection, opts]);

  const copyConsoleScript = useCallback(() => {
    if (disabled) return;
    const script = generateSectionCopierConsoleScript(courseIds, sourceSection, targetSection, opts);
    navigator.clipboard.writeText(script).then(() => {
      toast.success('Script copiado! Cole no console (F12) da página do curso de origem.');
    }).catch(() => {
      toast.error('Erro ao copiar script.');
    });
  }, [disabled, courseIds, sourceSection, targetSection, opts, toast]);

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PageHeader
        title="Copiador de Seções"
        description="Replique uma seção inteira (nome, descrição e recursos) do Moodle para várias disciplinas de uma vez."
      />

      <div className="flex-1 p-6 max-w-4xl mx-auto w-full space-y-8">

        <Card>
          <CardHeader icon="📚" title="Seção de Origem" subtitle="Qual seção do curso de origem será copiada." />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <SectionPicker value={sourceSection} onChange={setSourceSection} label="Seção a copiar" />

            <div className="space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input type="checkbox" className="w-4 h-4 accent-blue-600" checked={sameNumber} onChange={(e) => setSameNumber(e.target.checked)} />
                Usar a mesma seção nos cursos de destino
              </label>
              {!sameNumber && (
                <SectionPicker value={customTarget} onChange={setCustomTarget} label="Seção de destino" />
              )}


              <div className="gap-4">
                <CardHeader icon="⚙️" title="O que copiar" />
                <Toggle
                  checked={copyName}
                  onChange={setCopyName}
                  title="Nome e descrição da seção"
                  description="Substitui o nome e o resumo da seção de destino."
                />
                <Toggle
                  checked={copyModules}
                  onChange={setCopyModules}
                  title="Recursos e atividades da seção"
                  description="Cria no destino uma cópia de cada item, na mesma ordem."
                />
            {nothingToCopy && <p className="text-sm text-amber-600 mt-3">Marque pelo menos uma opção.</p>}
              </div>
            </div>


          </div>
        </Card>

        <Card>
          <CardHeader icon="🎯" title="Cursos de Destino" badge={`${courseIds.length} curso(s) identificado(s)`} />
          <CourseTargets value={targetCourses} onChange={setTargetCourses} courseIds={courseIds} />
        </Card>

        {/* <Card>
          <CardHeader icon="⚙️" title="O que copiar" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Toggle
              checked={copyName}
              onChange={setCopyName}
              title="Nome e descrição da seção"
              description="Substitui o nome e o resumo da seção de destino."
            />
            <Toggle
              checked={copyModules}
              onChange={setCopyModules}
              title="Recursos e atividades da seção"
              description="Cria no destino uma cópia de cada item, na mesma ordem."
            />
          </div>
          {nothingToCopy && <p className="text-sm text-amber-600 mt-3">Marque pelo menos uma opção.</p>}
        </Card> */}

        <Card>
          <CardHeader icon="🚀" title="Executar Cópia" subtitle={`Seção ${sourceSection} → seção ${targetSection} em ${courseIds.length} curso(s)`} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <BookmarkletLink
              icon="⭐"
              title="Favorito de Cópia de Seção"
              description="Arraste para a barra de favoritos"
              color="amber"
              bookmarkletUrl={bookmarkletUrl}
              disabled={disabled}
            />
            <ActionCard
              icon="💻"
              title="Script de Console"
              description="Clique para copiar o código (F12)"
              color="indigo"
              onClick={copyConsoleScript}
              disabled={disabled}
            />
          </div>
        </Card>

        <Card>
          <CardHeader icon="🪄" title="Como funciona?" />
          <ol className="list-decimal list-inside space-y-2 text-slate-600 dark:text-slate-300">
            <li>Escolha a seção (importe as seções uma vez para escolher pelo nome).</li>
            <li>Preencha os cursos de destino (lista compartilhada com o Copiador de Recursos e o Criador de Aulas).</li>
            <li>No Moodle, abra a <strong>página inicial do curso de origem</strong>, de preferência com o <strong>Modo de edição</strong> ativado.</li>
            <li>Clique no favorito ou cole o script no console (F12) e confirme. O andamento aparece no console.</li>
          </ol>
          <ul className="mt-4 space-y-1 text-sm text-slate-600 dark:text-slate-300 list-disc list-inside">
            <li>Se a seção não existir no destino, o script cria as seções que faltam no fim do curso.</li>
            <li>O curso de origem é ignorado se estiver na lista.</li>
            <li>Os recursos são <strong>adicionados</strong> à seção de destino. Rodar duas vezes duplica os itens.</li>
          </ul>
          <div className="mt-4 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/50 rounded-lg text-amber-800 dark:text-amber-400 text-sm">
            <strong>Atenção:</strong> Assim como no Copiador de Recursos, arquivos anexados e imagens enviadas dentro dos textos podem não ser copiados. Restrições de acesso, agrupamentos e categoria de nota ficam com o padrão do curso de destino, porque dependem de IDs de cada curso.
          </div>
        </Card>
      </div>
    </div>
  );
}
