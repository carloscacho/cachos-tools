'use client';

import { useState, useMemo, useCallback } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { useToast } from '@/contexts/ToastContext';
import { useSharedCourses } from '@/hooks/useSharedCourses';
import { useCourseGroups } from '@/hooks/useCourseGroups';
import { Card } from '@/components/ui/Card';
import { CardHeader } from '@/components/ui/CardHeader';
import { ActionCard } from '@/components/ui/ActionCard';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { generateResourceCopierConsoleScript, generateResourceCopierBookmarklet } from '@/scripts/moodle-scripts';

// Parser para extrair IDs de cursos de URLs ou texto
function extractCourseIds(text) {
  if (!text) return [];
  const lines = text.split('\n');
  const ids = [];
  
  for (let line of lines) {
    line = line.trim();
    if (!line) continue;
    
    const urlMatch = line.match(/[?&]id=(\d+)/);
    if (urlMatch) {
      ids.push(urlMatch[1]);
      continue;
    }
    
    const anyNum = line.match(/^(\d+)$/);
    if (anyNum) {
      ids.push(anyNum[1]);
    }
  }
  
  return [...new Set(ids)];
}

export default function CopiadorRecursosPage() {
  const toast = useToast();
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Links ou IDs dos Cursos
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
                  placeholder="Cole os links ou IDs aqui (um por linha)&#10;Ex: https://presencial.ifms.edu.br/course/view.php?id=5123&#10;5125&#10;5560"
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
                  onChange={(e) => setTargetSection(parseInt(e.target.value) || 0)}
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
                    <span key={id} className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      ID: {id}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Distribuição */}
        <Card>
          <CardHeader icon="🚀" title="Executar Clonagem" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ActionCard 
              icon="⭐"
              title="Favorito de Clonagem"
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
              onClick={copyConsoleScript}
              disabled={courseIds.length === 0}
            />
          </div>
        </Card>

        {/* Como Funciona */}
        <Card>
          <CardHeader icon="🪄" title="Como funciona?" />
          <ol className="list-decimal list-inside space-y-2 text-slate-600 dark:text-slate-300">
            <li>Preencha a lista de cursos de destino (sincronizada com o Criador de Aula).</li>
            <li>No Moodle, abra a <strong>página de edição</strong> do recurso que você quer copiar (ex: <i>Editar configurações</i> de um Questionário).</li>
            <li>Arraste o botão de Favorito para a barra de favoritos, ou copie o script do Console.</li>
            <li>Clique no favorito (ou execute o script no Console) estando na página de edição. Ele lerá todas as configurações atuais e fará a clonagem para os cursos.</li>
          </ol>
          <div className="mt-4 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/50 rounded-lg text-amber-800 dark:text-amber-400 text-sm">
            <strong>Atenção:</strong> Arquivos anexados diretamente (como PDFs submetidos dentro da área de arquivos do recurso) podem não ser copiados devido à arquitetura de rascunhos do Moodle. Textos, datas, notas e opções serão clonados 100%.
          </div>
        </Card>

      </div>
    </div>
  );
}
