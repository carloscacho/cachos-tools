'use client';

import { useState, useEffect } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { CardHeader } from '@/components/ui/CardHeader';
import { useToast } from '@/contexts/ToastContext';

export default function VinculadorTurmasPage() {
  const toast = useToast();
  const [groups, setGroups] = useState([]);
  const [groupName, setGroupName] = useState('');
  const [linksText, setLinksText] = useState('');

  useEffect(() => {
    const saved = localStorage.getItem('cachos_tools_course_groups');
    if (saved) {
      try {
        setGroups(JSON.parse(saved));
      } catch (e) {
        console.error('Erro ao ler grupos do localStorage', e);
      }
    }
  }, []);

  const saveGroups = (newGroups) => {
    setGroups(newGroups);
    localStorage.setItem('cachos_tools_course_groups', JSON.stringify(newGroups));
  };

  const handleCreateGroup = () => {
    if (!groupName.trim()) {
      toast.warning('Dê um nome para o grupo.');
      return;
    }

    if (!linksText.trim()) {
      toast.warning('Cole os links do Moodle ou IDs numéricos.');
      return;
    }

    // Extract IDs using regex. It captures id=XXXX or standalone numbers
    const lines = linksText.split('\n');
    const ids = [];
    lines.forEach(line => {
      const match = line.match(/id=(\d+)/);
      if (match && match[1]) {
        ids.push(match[1]);
      } else {
        const numMatch = line.match(/^\s*(\d+)\s*$/);
        if (numMatch && numMatch[1]) {
          ids.push(numMatch[1]);
        }
      }
    });

    const uniqueIds = [...new Set(ids)];
    
    if (uniqueIds.length === 0) {
      toast.error('Nenhum ID de curso encontrado nos links fornecidos.');
      return;
    }

    const newGroup = {
      id: Date.now().toString(),
      name: groupName.trim(),
      courses: uniqueIds,
      createdAt: new Date().toISOString()
    };

    saveGroups([...groups, newGroup]);
    setGroupName('');
    setLinksText('');
    toast.success(`Grupo "${newGroup.name}" salvo com ${uniqueIds.length} turmas!`);
  };

  const handleDeleteGroup = (groupId) => {
    if (confirm('Tem certeza que deseja excluir este grupo?')) {
      const updated = groups.filter(g => g.id !== groupId);
      saveGroups(updated);
      toast.success('Grupo excluído.');
    }
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PageHeader 
        title="Vinculador de Turmas" 
        description="Agrupe IDs de turmas do Moodle para utilizá-los rapidamente em outras ferramentas."
      />

      <div className="flex-1 p-6 max-w-4xl mx-auto w-full space-y-8">
        <Card>
          <CardHeader icon="🔗" title="Novo Grupo de Turmas" subtitle="Crie um novo grupo colando os links do Moodle." />
          
          <div className="space-y-4 mt-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-slate-700 dark:text-slate-300">
                Nome do Grupo (ex: Algoritmos - Matutino)
              </label>
              <input
                type="text"
                className="w-full p-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="Nome descritivo"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-1 text-slate-700 dark:text-slate-300">
                Links ou IDs (um por linha)
              </label>
              <textarea
                className="w-full h-32 p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono text-sm resize-none"
                placeholder={`https://presencial.ifms.edu.br/course/view.php?id=5560\nhttps://presencial.ifms.edu.br/course/view.php?id=5561\n5562`}
                value={linksText}
                onChange={(e) => setLinksText(e.target.value)}
              />
            </div>
            
            <button
              onClick={handleCreateGroup}
              className="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2 w-full sm:w-auto"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
              Salvar Grupo
            </button>
          </div>
        </Card>

        <Card>
          <CardHeader icon="📂" title="Grupos Salvos" subtitle="Gerencie seus grupos de turmas cadastrados." />
          
          <div className="mt-4">
            {groups.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-sm border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                Nenhum grupo cadastrado ainda.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {groups.map(group => (
                  <div key={group.id} className="p-4 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex flex-col justify-between group">
                    <div>
                      <div className="flex justify-between items-start mb-2">
                        <h4 className="font-semibold text-slate-800 dark:text-slate-100">{group.name}</h4>
                        <button 
                          onClick={() => handleDeleteGroup(group.id)}
                          className="text-slate-400 hover:text-rose-500 transition-colors p-1"
                          title="Excluir grupo"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1 mt-3">
                        {group.courses.map(id => (
                          <span key={id} className="px-2 py-0.5 rounded text-xs font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            {id}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="mt-4 text-xs text-slate-500">
                      Criado em {new Date(group.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
