'use client';

import { useState, useEffect, useCallback } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { CardHeader } from '@/components/ui/CardHeader';
import { useToast } from '@/contexts/ToastContext';

// IDs do sistema acadêmico
const ETAPAS = {
  PARCIAL_1: '176',
  RECUPERACAO_1: '179',
  PARCIAL_2: '177',
  RECUPERACAO_2: '178',
};

const TIPOS = {
  TRABALHOS: '2',
  SEMINARIOS: '3',
  PROVA_ESCRITA: '16',
  PROVA_ORAL: '17',
  LISTA_EXERCICIOS: '21',
  PROJETO: '23',
};

const TIPO_LABELS = {
  '2': 'Trabalhos',
  '3': 'Seminários',
  '4': 'Outros',
  '15': 'Auto Avaliação',
  '16': 'Prova Escrita',
  '17': 'Prova Oral',
  '18': 'Prova Prática',
  '19': 'Relatório',
  '20': 'Produção de Texto',
  '21': 'Lista de Exercícios',
  '22': 'Atividade Prática',
  '23': 'Projeto',
  '24': 'Portifólio',
};

const ETAPA_LABELS = {
  '176': 'Parcial 1',
  '179': 'Recuperação 1',
  '177': 'Parcial 2',
  '178': 'Recuperação 2',
};

const METODO_LABELS = {
  '0': 'Soma',
  '1': 'Média Ponderada',
};

const STORAGE_KEY = 'cachos_tools_academico_groups';

function addDays(dateStr, days) {
  const [d, m, y] = dateStr.split('/').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  return formatDate(date);
}

function formatDate(date) {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}/${m}/${y}`;
}

function getNextSaturday(dateStr) {
  const [d, m, y] = dateStr.split('/').map(Number);
  const date = new Date(y, m - 1, d);
  const dayOfWeek = date.getDay();
  const daysUntilSaturday = (6 - dayOfWeek + 7) % 7 || 7;
  date.setDate(date.getDate() + daysUntilSaturday);
  return formatDate(date);
}

function dateToInputValue(dateStr) {
  if (!dateStr) return '';
  const [d, m, y] = dateStr.split('/');
  return `${y}-${m}-${d}`;
}

function inputValueToDate(inputVal) {
  if (!inputVal) return '';
  const [y, m, d] = inputVal.split('-');
  return `${d}/${m}/${y}`;
}

function generateAvaliacoes(classeId, dataProvaB1, dataProvaB2) {
  const avaliacoes = [];

  // --- 1º Bimestre ---
  // Atividades EAD (1 semana antes da B1)
  avaliacoes.push({
    classe_id: classeId,
    descricao: 'Atividades EAD',
    etapa_avaliacao_id: ETAPAS.PARCIAL_1,
    tipo_avaliacao_id: TIPOS.LISTA_EXERCICIOS,
    data_avaliacao: addDays(dataProvaB1, -7),
    valor: '10',
    metodo_calculo: '1',
    peso: '4',
  });

  // Prova B1
  avaliacoes.push({
    classe_id: classeId,
    descricao: 'Prova B1',
    etapa_avaliacao_id: ETAPAS.PARCIAL_1,
    tipo_avaliacao_id: TIPOS.PROVA_ESCRITA,
    data_avaliacao: dataProvaB1,
    valor: '10',
    metodo_calculo: '1',
    peso: '3',
  });

  // AT 1Bim (1 semana depois da B1)
  avaliacoes.push({
    classe_id: classeId,
    descricao: 'AT 1Bim',
    etapa_avaliacao_id: ETAPAS.PARCIAL_1,
    tipo_avaliacao_id: TIPOS.TRABALHOS,
    data_avaliacao: addDays(dataProvaB1, 7),
    valor: '10',
    metodo_calculo: '1',
    peso: '3',
  });

  // Rec 1B (2 semanas depois da B1)
  avaliacoes.push({
    classe_id: classeId,
    descricao: 'Rec 1B',
    etapa_avaliacao_id: ETAPAS.RECUPERACAO_1,
    tipo_avaliacao_id: TIPOS.PROVA_ORAL,
    data_avaliacao: addDays(dataProvaB1, 14),
    valor: '10',
    metodo_calculo: '0',
    peso: '',
  });

  // --- 2º Bimestre ---
  // Atividades EAD (1 semana antes da B2)
  avaliacoes.push({
    classe_id: classeId,
    descricao: 'Atividades EAD ',
    etapa_avaliacao_id: ETAPAS.PARCIAL_2,
    tipo_avaliacao_id: TIPOS.LISTA_EXERCICIOS,
    data_avaliacao: addDays(dataProvaB2, -7),
    valor: '10',
    metodo_calculo: '1',
    peso: '4',
  });

  // Prova B2
  avaliacoes.push({
    classe_id: classeId,
    descricao: 'Prova B2',
    etapa_avaliacao_id: ETAPAS.PARCIAL_2,
    tipo_avaliacao_id: TIPOS.PROVA_ESCRITA,
    data_avaliacao: dataProvaB2,
    valor: '10',
    metodo_calculo: '1',
    peso: '3',
  });

  // AT 2Bim (1 semana depois da B2)
  const dataAT2 = addDays(dataProvaB2, 7);
  avaliacoes.push({
    classe_id: classeId,
    descricao: 'AT 2Bim',
    etapa_avaliacao_id: ETAPAS.PARCIAL_2,
    tipo_avaliacao_id: TIPOS.PROJETO,
    data_avaliacao: dataAT2,
    valor: '10',
    metodo_calculo: '1',
    peso: '3',
  });

  // Ponto Extra (próximo sábado depois do AT 2Bim)
  avaliacoes.push({
    classe_id: classeId,
    descricao: 'Ponto Extra',
    etapa_avaliacao_id: ETAPAS.PARCIAL_2,
    tipo_avaliacao_id: TIPOS.SEMINARIOS,
    data_avaliacao: getNextSaturday(dataAT2),
    valor: '1',
    metodo_calculo: '0',
    peso: '',
  });

  // Rec 2B (2 semanas depois da B2)
  avaliacoes.push({
    classe_id: classeId,
    descricao: 'Rec 2B',
    etapa_avaliacao_id: ETAPAS.RECUPERACAO_2,
    tipo_avaliacao_id: TIPOS.PROVA_ORAL,
    data_avaliacao: addDays(dataProvaB2, 14),
    valor: '10',
    metodo_calculo: '0',
    peso: '',
  });

  return avaliacoes;
}

export default function GeradorAvaliacoesPage() {
  const toast = useToast();

  // --- Vinculador de Turmas ---
  const [groups, setGroups] = useState([]);
  const [groupName, setGroupName] = useState('');
  const [linksText, setLinksText] = useState('');

  // --- Geração ---
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [turmasDatas, setTurmasDatas] = useState({});
  const [avaliacoes, setAvaliacoes] = useState([]);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newGroups));
  };

  const handleCreateGroup = () => {
    if (!groupName.trim()) {
      toast.warning('Dê um nome para o grupo.');
      return;
    }
    if (!linksText.trim()) {
      toast.warning('Cole os links do acadêmico.');
      return;
    }

    const lines = linksText.split('\n');
    const ids = [];
    lines.forEach(line => {
      // Match /diario/XXXXX or standalone numbers
      const match = line.match(/diario\/(\d+)/);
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
      toast.error('Nenhum classe_id encontrado nos links fornecidos.');
      return;
    }

    const newGroup = {
      id: Date.now().toString(),
      name: groupName.trim(),
      classes: uniqueIds,
      createdAt: new Date().toISOString(),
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
      if (selectedGroupId === groupId) {
        setSelectedGroupId('');
        setTurmasDatas({});
        setAvaliacoes([]);
      }
      toast.success('Grupo excluído.');
    }
  };

  const selectedGroup = groups.find(g => g.id === selectedGroupId);

  const handleSelectGroup = (groupId) => {
    setSelectedGroupId(groupId);
    setAvaliacoes([]);
    // Initialize dates for each class
    const group = groups.find(g => g.id === groupId);
    if (group) {
      const datas = {};
      group.classes.forEach(cid => {
        datas[cid] = { provaB1: '', provaB2: '' };
      });
      setTurmasDatas(datas);
    }
  };

  const handleDateChange = (classeId, field, value) => {
    setTurmasDatas(prev => ({
      ...prev,
      [classeId]: { ...prev[classeId], [field]: value },
    }));
  };

  const handleGerar = () => {
    if (!selectedGroup) return;

    const allAvaliacoes = [];
    for (const cid of selectedGroup.classes) {
      const datas = turmasDatas[cid];
      if (!datas?.provaB1 || !datas?.provaB2) {
        toast.warning(`Preencha as datas da Prova B1 e B2 para a turma ${cid}.`);
        return;
      }
      const b1 = inputValueToDate(datas.provaB1);
      const b2 = inputValueToDate(datas.provaB2);
      const avs = generateAvaliacoes(cid, b1, b2);
      allAvaliacoes.push(...avs);
    }

    setAvaliacoes(allAvaliacoes);
    toast.success(`${allAvaliacoes.length} avaliações geradas!`);
  };

  const handleEditAvaliacao = (index, field, value) => {
    setAvaliacoes(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleRemoveAvaliacao = (index) => {
    setAvaliacoes(prev => prev.filter((_, i) => i !== index));
  };

  const handleExportCSV = () => {
    if (avaliacoes.length === 0) return;

    const header = 'classe_id;descricao;etapa_avaliacao_id;tipo_avaliacao_id;data_avaliacao;valor;metodo_calculo;peso';
    const rows = avaliacoes.map(a =>
      `${a.classe_id};${a.descricao};${a.etapa_avaliacao_id};${a.tipo_avaliacao_id};${a.data_avaliacao};${a.valor};${a.metodo_calculo};${a.peso}`
    );

    const csvContent = [header, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `avaliacoes_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('CSV exportado!');
  };

  // Group avaliacoes by classe_id for display
  const avaliacoesByClasse = avaliacoes.reduce((acc, av, idx) => {
    if (!acc[av.classe_id]) acc[av.classe_id] = [];
    acc[av.classe_id].push({ ...av, _index: idx });
    return acc;
  }, {});

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PageHeader
        title="Gerador de Avaliações"
        description="Monte o calendário de avaliações automaticamente e exporte para CSV."
      />

      <div className="flex-1 p-6 max-w-5xl mx-auto w-full space-y-8">
        {/* Seção 1: Vinculador de Turmas */}
        <Card>
          <CardHeader
            icon="🔗"
            title="Turmas do Acadêmico"
            subtitle="Cadastre os classe_ids das turmas colando os links do sistema acadêmico."
          />

          <div className="space-y-4 mt-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-slate-700 dark:text-slate-300">
                Nome do Grupo (ex: DevWeb - 2026/1)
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
                className="w-full h-28 p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono text-sm resize-none"
                placeholder={`https://academico.ifms.edu.br/administrativo/professores/diario/89655/avaliacoes\nhttps://academico.ifms.edu.br/administrativo/professores/diario/83913/avaliacoes\n89700`}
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

          {/* Grupos salvos */}
          {groups.length > 0 && (
            <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700">
              <h4 className="text-sm font-semibold mb-3 text-slate-700 dark:text-slate-300">
                Grupos Salvos
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {groups.map(group => (
                  <div
                    key={group.id}
                    className={`p-4 border rounded-xl flex flex-col justify-between transition-all cursor-pointer ${
                      selectedGroupId === group.id
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20 ring-2 ring-indigo-500/30'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-indigo-300'
                    }`}
                    onClick={() => handleSelectGroup(group.id)}
                  >
                    <div>
                      <div className="flex justify-between items-start mb-2">
                        <h4 className="font-semibold text-slate-800 dark:text-slate-100">{group.name}</h4>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleDeleteGroup(group.id); }}
                          className="text-slate-400 hover:text-rose-500 transition-colors p-1"
                          title="Excluir grupo"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {group.classes.map(id => (
                          <span key={id} className="px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                            {id}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="mt-3 text-xs text-slate-500">
                      {group.classes.length} turma{group.classes.length > 1 ? 's' : ''} • Criado em {new Date(group.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* Seção 2: Datas das Provas */}
        {selectedGroup && (
          <Card>
            <CardHeader
              icon="📅"
              title="Datas das Provas"
              subtitle={`Informe as datas da Prova B1 e B2 para cada turma do grupo "${selectedGroup.name}".`}
            />

            <div className="mt-4 space-y-4">
              {selectedGroup.classes.map(cid => (
                <div key={cid} className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl">
                  <div className="shrink-0">
                    <span className="px-3 py-1 rounded-lg text-sm font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      {cid}
                    </span>
                  </div>
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1 text-slate-500 dark:text-slate-400">
                        Data Prova B1
                      </label>
                      <input
                        type="date"
                        className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                        value={turmasDatas[cid]?.provaB1 || ''}
                        onChange={(e) => handleDateChange(cid, 'provaB1', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1 text-slate-500 dark:text-slate-400">
                        Data Prova B2
                      </label>
                      <input
                        type="date"
                        className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                        value={turmasDatas[cid]?.provaB2 || ''}
                        onChange={(e) => handleDateChange(cid, 'provaB2', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              ))}

              <button
                onClick={handleGerar}
                className="w-full sm:w-auto px-8 py-3 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white rounded-xl font-semibold transition-all shadow-lg hover:shadow-xl flex items-center justify-center gap-2"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v4"/><path d="m16.24 7.76-2.12 2.12"/><path d="M20 12h-4"/><path d="m16.24 16.24-2.12-2.12"/><path d="M12 20v-4"/><path d="m7.76 16.24 2.12-2.12"/><path d="M4 12h4"/><path d="m7.76 7.76 2.12 2.12"/></svg>
                Gerar Avaliações
              </button>
            </div>
          </Card>
        )}

        {/* Seção 3: Tabela Editável + Exportação */}
        {avaliacoes.length > 0 && (
          <Card className="overflow-visible">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
              <CardHeader
                icon="📋"
                title="Avaliações Geradas"
                subtitle={`${avaliacoes.length} avaliações para ${Object.keys(avaliacoesByClasse).length} turma(s).`}
              />
              <button
                onClick={handleExportCSV}
                className="shrink-0 px-6 py-2.5 bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 text-white rounded-xl font-semibold transition-all shadow-lg hover:shadow-xl flex items-center gap-2"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                Exportar CSV
              </button>
            </div>

            {Object.entries(avaliacoesByClasse).map(([classeId, avs]) => (
              <div key={classeId} className="mb-6 last:mb-0">
                <h4 className="text-sm font-bold mb-3 px-1 text-slate-600 dark:text-slate-400 flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300 text-xs font-bold border border-indigo-200 dark:border-indigo-800">
                    Turma {classeId}
                  </span>
                </h4>

                <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800/80">
                        <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Data</th>
                        <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Descrição</th>
                        <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Etapa</th>
                        <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Tipo</th>
                        <th className="px-3 py-2 text-center font-semibold text-slate-600 dark:text-slate-300">Peso</th>
                        <th className="px-3 py-2 text-center font-semibold text-slate-600 dark:text-slate-300">Cálculo</th>
                        <th className="px-3 py-2 text-center font-semibold text-slate-600 dark:text-slate-300">Valor</th>
                        <th className="px-3 py-2 text-center font-semibold text-slate-600 dark:text-slate-300 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                      {avs.map(av => (
                        <tr key={av._index} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                          <td className="px-3 py-2">
                            <input
                              type="date"
                              className="w-full p-1 bg-transparent border border-slate-200 dark:border-slate-700 rounded text-xs focus:ring-1 focus:ring-indigo-500"
                              value={dateToInputValue(av.data_avaliacao)}
                              onChange={(e) => handleEditAvaliacao(av._index, 'data_avaliacao', inputValueToDate(e.target.value))}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              className="w-full p-1 bg-transparent border border-slate-200 dark:border-slate-700 rounded text-xs focus:ring-1 focus:ring-indigo-500"
                              value={av.descricao}
                              onChange={(e) => handleEditAvaliacao(av._index, 'descricao', e.target.value)}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              className="w-full p-1 bg-transparent border border-slate-200 dark:border-slate-700 rounded text-xs focus:ring-1 focus:ring-indigo-500"
                              value={av.etapa_avaliacao_id}
                              onChange={(e) => handleEditAvaliacao(av._index, 'etapa_avaliacao_id', e.target.value)}
                            >
                              {Object.entries(ETAPA_LABELS).map(([val, label]) => (
                                <option key={val} value={val}>{label}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <select
                              className="w-full p-1 bg-transparent border border-slate-200 dark:border-slate-700 rounded text-xs focus:ring-1 focus:ring-indigo-500"
                              value={av.tipo_avaliacao_id}
                              onChange={(e) => handleEditAvaliacao(av._index, 'tipo_avaliacao_id', e.target.value)}
                            >
                              {Object.entries(TIPO_LABELS).map(([val, label]) => (
                                <option key={val} value={val}>{label}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="10"
                              className="w-16 mx-auto p-1 bg-transparent border border-slate-200 dark:border-slate-700 rounded text-xs text-center focus:ring-1 focus:ring-indigo-500"
                              value={av.peso}
                              onChange={(e) => handleEditAvaliacao(av._index, 'peso', e.target.value)}
                            />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <select
                              className="w-full p-1 bg-transparent border border-slate-200 dark:border-slate-700 rounded text-xs focus:ring-1 focus:ring-indigo-500"
                              value={av.metodo_calculo}
                              onChange={(e) => handleEditAvaliacao(av._index, 'metodo_calculo', e.target.value)}
                            >
                              {Object.entries(METODO_LABELS).map(([val, label]) => (
                                <option key={val} value={val}>{label}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="10"
                              className="w-16 mx-auto p-1 bg-transparent border border-slate-200 dark:border-slate-700 rounded text-xs text-center focus:ring-1 focus:ring-indigo-500"
                              value={av.valor}
                              onChange={(e) => handleEditAvaliacao(av._index, 'valor', e.target.value)}
                            />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              onClick={() => handleRemoveAvaliacao(av._index)}
                              className="text-slate-400 hover:text-rose-500 transition-colors p-1"
                              title="Remover avaliação"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}
