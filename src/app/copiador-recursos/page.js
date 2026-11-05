'use client';

import { useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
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
import { generateResourceCopierConsoleScript, generateResourceCopierBookmarklet } from '@/scripts/moodle-scripts';

export default function CopiadorRecursosPage() {
  const toast = useToast();
  const [targetCourses, setTargetCourses] = useSharedCourses();
  const [targetSection, setTargetSection] = useState(0);

  const courseIds = useMemo(() => extractCourseIds(targetCourses), [targetCourses]);

  const bookmarkletUrl = useMemo(() => {
    if (courseIds.length === 0) return '';
    return generateResourceCopierBookmarklet(courseIds, targetSection);
  }, [courseIds, targetSection]);

  const copyConsoleScript = useCallback(() => {
    if (courseIds.length === 0) {
      toast.error('Informe pelo menos um curso.');
      return;
    }
    const script = generateResourceCopierConsoleScript(courseIds, targetSection);
    navigator.clipboard.writeText(script).then(() => {
      toast.success('Script de cópia copiado! Cole no console do Moodle.');
    }).catch(() => {
      toast.error('Erro ao copiar script.');
    });
  }, [courseIds, targetSection, toast]);

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PageHeader
        title="Copiador de Recursos"
        description="Clone atividades, questionários e outros recursos do Moodle para múltiplas disciplinas simultaneamente."
      />

      <div className="flex-1 p-6 max-w-4xl mx-auto w-full space-y-8">

        {/* Cursos Destino */}
        <Card>
          <CardHeader
            icon="🎯"
            title="Cursos de Destino"
            badge={`${courseIds.length} curso(s) identificado(s)`}
          />
          <div className="space-y-6">
            <CourseTargets value={targetCourses} onChange={setTargetCourses} courseIds={courseIds} label="Links ou IDs dos Cursos" />
            <SectionPicker value={targetSection} onChange={setTargetSection} />
          </div>
        </Card>

        {/* Distribuição */}
        <Card>
          <CardHeader icon="🚀" title="Executar Clonagem" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <BookmarkletLink
              icon="⭐"
              title="Favorito de Clonagem"
              description="Arraste para a barra de favoritos"
              color="blue"
              bookmarkletUrl={bookmarkletUrl}
              disabled={courseIds.length === 0}
            />

            <ActionCard
              icon="💻"
              title="Script de Console"
              description="Clique para copiar o código (F12)"
              color="indigo"
              onClick={copyConsoleScript}
              disabled={courseIds.length === 0}
            />
          </div>
        </Card>

        {/* Como Funciona */}
        <Card>
          <CardHeader icon="🪄" title="Como funciona?" />
          <ol className="list-decimal list-inside space-y-2 text-slate-600 dark:text-slate-300">
            <li>Preencha a lista de cursos de destino (sincronizada com o Criador de Aula e o Copiador de Seções).</li>
            <li>No Moodle, abra a <strong>página de edição</strong> do recurso que você quer copiar (ex: <i>Editar configurações</i> de um Questionário).</li>
            <li>Arraste o botão de Favorito para a barra de favoritos, ou copie o script do Console.</li>
            <li>Clique no favorito (ou execute o script no Console) estando na página de edição. Ele lerá todas as configurações atuais e fará a clonagem para os cursos.</li>
          </ol>
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            Precisa copiar uma seção inteira? Use o <Link href="/copiador-secoes" className="text-blue-600 dark:text-blue-400 underline">Copiador de Seções</Link>.
          </p>
          <div className="mt-4 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/50 rounded-lg text-amber-800 dark:text-amber-400 text-sm">
            <strong>Atenção:</strong> Arquivos anexados diretamente (como PDFs submetidos dentro da área de arquivos do recurso) podem não ser copiados devido à arquitetura de rascunhos do Moodle. Textos, datas, notas e opções serão clonados 100%.
          </div>
        </Card>

      </div>
    </div>
  );
}
