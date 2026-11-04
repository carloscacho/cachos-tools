'use client';

import { useCallback } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { useToast } from '@/contexts/ToastContext';
import { Card } from '@/components/ui/Card';
import { CardHeader } from '@/components/ui/CardHeader';
import { ActionCard } from '@/components/ui/ActionCard';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { PREENCHEDOR_SCRIPT_MOODLE } from '@/scripts/moodle-scripts';

export default function PreenchedorNotasPage() {
  const toast = useToast();

  const copyScript = useCallback(() => {
    navigator.clipboard.writeText(PREENCHEDOR_SCRIPT_MOODLE).then(() => {
      toast.success('Script copiado! Cole no console da página da Atividade no Moodle.');
    }).catch(() => {
      toast.error('Erro ao copiar. Tente manualmente.');
    });
  }, [toast]);

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PageHeader 
        title="Preenchedor de Notas (Moodle)" 
        description="Lance notas no Moodle automaticamente lendo os dados exportados via CSV." 
      />

      <div className="flex-1 p-6 max-w-4xl mx-auto w-full space-y-8">
        
        {/* Atalho: script com notas embutidas */}
        <div className="rounded-xl border border-violet-200 dark:border-violet-800/50 bg-violet-50 dark:bg-violet-900/20 p-4 text-sm text-violet-800 dark:text-violet-200">
          <p className="font-bold">⚡ Atalho: sem CSV</p>
          <p className="mt-1">
            Nos avaliadores (Código, Prints e Mobile), clique em <strong>&quot;Copiar Script Moodle&quot;</strong>. O script já vai com as notas.
            No Moodle, abra &quot;Ver todos os envios&quot; com a Avaliação rápida ativa, cole no console (F12) e aperte Enter. As notas são preenchidas na hora.
            Depois, clique em &quot;Salvar todas as avaliações rápidas&quot;.
          </p>
        </div>

        {/* Passos e Ações */}
        <Card>
          <CardHeader icon="🪄" title="Como utilizar o preenchedor" subtitle="Siga os passos abaixo para carregar as notas no Moodle." />
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-4">
            <div className="space-y-6">
              {[
                { n: 1, text: 'Gere as Notas', detail: 'Baixe o CSV de notas pelo Avaliador WEB.' },
                { n: 2, text: 'Vá para o Moodle', detail: 'Abra a atividade e clique em "Ver todos os envios".' },
                { n: 3, text: 'Habilite a Avaliação rápida', detail: 'No fim da página de notas da atividade.' },
                { n: 4, text: 'Cole o script', detail: 'Abra o console (F12), cole o script e aperte Enter.' },
                { n: 5, text: 'Faça upload do CSV', detail: 'Clique no novo botão verde que aparecerá na tela e selecione o arquivo CSV.' },
                { n: 6, text: 'Salve no Moodle', detail: 'Clique em "Salvar todas as avaliações rápidas" no Moodle.' },
              ].map((step) => (
                <div key={step.n} className="flex gap-4 items-start">
                  <span className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-sm font-bold shrink-0 mt-0.5 border border-emerald-200 dark:border-emerald-800/50">
                    {step.n}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{step.text}</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{step.detail}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col justify-center gap-4">
              <ActionCard 
                icon="💻"
                title="Copiar Script"
                description="Clique aqui para copiar o código para área de transferência."
                color="emerald"
                onClick={copyScript}
              />
              
              <div className="mt-4">
                <CodeBlock 
                  code={PREENCHEDOR_SCRIPT_MOODLE} 
                  language="javascript" 
                  maxHeight="300px" 
                />
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
