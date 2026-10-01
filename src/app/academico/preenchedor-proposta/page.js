'use client';

import { useState, useMemo } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { CardHeader } from '@/components/ui/CardHeader';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { BookmarkletLink } from '@/components/ui/BookmarkletLink';
import { useToast } from '@/contexts/ToastContext';
import {
  generatePreenchimentoPropostaBookmarkletUrl,
  generatePreenchimentoPropostaScript,
} from '@/scripts/academico-scripts';

// --- Mapeamentos de Metodologia → IDs ---

const TECNICA_MAP = {
  'aula pratica': '2',
  'debate': '8',
  'dramatizacao': '6',
  'estudo de caso': '9',
  'estudo dirigido': '3',
  'expositiva': '1',
  'dialogada': '1',
  'expositiva/dialogada': '1',
  'extensao': '25',
  'juri simulado': '13',
  'painel integrado': '11',
  'palestra': '7',
  'pesquisa': '5',
  'seminario': '10',
  'trabalho em grupo': '4',
  'visita tecnica': '12',
};

const RECURSO_MAP = {
  'biblioteca': '24',
  'ficha avaliativa': '21',
  'filme': '22',
  'laboratorio': '18',
  'livro didatico': '20',
  'lousa digital': '16',
  'material concreto': '23',
  'material impresso': '19',
  'apostila': '19',
  'projetor': '15',
  'multimidia': '15',
  'quadro branco': '14',
  'canetao': '14',
  'tv': '17',
  'dvd': '17',
};

const TECNICA_LABELS = {
  '2': 'Aula prática',
  '8': 'Debate',
  '6': 'Dramatização',
  '9': 'Estudo de caso',
  '3': 'Estudo dirigido',
  '1': 'Expositiva/dialogada',
  '25': 'Extensão',
  '13': 'Júri simulado',
  '11': 'Painel integrado',
  '7': 'Palestra',
  '5': 'Pesquisa',
  '10': 'Seminário',
  '4': 'Trabalho em grupo',
  '12': 'Visita técnica',
};

const RECURSO_LABELS = {
  '24': 'Biblioteca',
  '21': 'Ficha avaliativa',
  '22': 'Filme',
  '18': 'Laboratório',
  '20': 'Livro didático',
  '16': 'Lousa Digital',
  '23': 'Material concreto específico',
  '19': 'Material impresso',
  '15': 'Projetor multimídia',
  '14': 'Quadro branco/canetão',
  '17': 'TV, DVD',
};

// Keywords to detect exam/recovery lines in old plan
const EXAM_KEYWORDS = ['prova', 'rec ', 'recuper', 'avalia'];

function normalize(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function parseMetodologia(text) {
  const normalizedText = normalize(text);
  const tecnicas = new Set();
  const recursos = new Set();

  for (const [key, id] of Object.entries(TECNICA_MAP)) {
    if (normalizedText.includes(key)) {
      tecnicas.add(id);
    }
  }

  for (const [key, id] of Object.entries(RECURSO_MAP)) {
    if (normalizedText.includes(key)) {
      recursos.add(id);
    }
  }

  return {
    tecnicas: [...tecnicas],
    recursos: [...recursos],
  };
}

function isExamLine(observacoes) {
  const norm = normalize(observacoes);
  return EXAM_KEYWORDS.some(kw => norm.includes(kw));
}

function weekContainsDate(weekStart, weekEnd, month, dateStr) {
  if (!dateStr) return false;
  const parts = dateStr.split('/');
  if (parts.length < 2) return false;
  const dd = parseInt(parts[0], 10);
  const mm = parseInt(parts[1], 10);
  
  const start = parseInt(weekStart, 10);
  const end = parseInt(weekEnd, 10);
  
  if (isNaN(start) || isNaN(end) || isNaN(dd) || isNaN(mm)) return false;

  if (start <= end) {
    return mm === month && dd >= start && dd <= end;
  } else {
    // Week crosses month boundary (e.g. 28 de Agosto a 01 de Setembro)
    const nextMonth = (month % 12) + 1;
    return (mm === month && dd >= start) || (mm === nextMonth && dd <= end);
  }
}

// Extract month number from table text like "8 - Agosto"
function extractMonth(mesText) {
  if (!mesText) return 0;
  const match = mesText.match(/^(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

// Helpers for classifying evaluations
function classifyAvaliacao(descricao) {
  const norm = normalize(descricao || '');
  if (norm.includes('rec')) {
    const is2 = norm.includes('2') || norm.includes('2b');
    return { type: 'RECUPERACAO', label: is2 ? 'Recuperação do 2º Bimestre' : 'Recuperação do 1º Bimestre' };
  }
  if (norm.includes('prova')) {
    // Adiciona contexto ao label da prova
    const provaLabel = descricao + '. Os conteúdos da prova será';
    return { type: 'PROVA', label: provaLabel };
  }
  if (norm.includes('at ') || norm.includes('trabalho') || norm.includes('atividade')) {
    const is2 = norm.includes('2') || norm.includes('2b');
    return { type: 'TRABALHO', label: is2 ? 'Entrega da Atividade do 2º Bimestre' : 'Entrega da Atividade do 1º Bimestre' };
  }
  if (norm.includes('ead')) {
    return { type: 'EAD', label: descricao };
  }
  return { type: 'OUTRO', label: descricao };
}

export default function PreenchedorPropostaPage() {
  const toast = useToast();

  const [planoRows, setPlanoRows] = useState([]);
  const [avaliacoes, setAvaliacoes] = useState([]);
  const [selectedClasseId, setSelectedClasseId] = useState('');
  const [tabelaSemanas, setTabelaSemanas] = useState([]);
  const [propostas, setPropostas] = useState([]);
  const [planoFileName, setPlanoFileName] = useState('');
  const [avalFileName, setAvalFileName] = useState('');
  const [errorPlano, setErrorPlano] = useState('');
  const [errorAval, setErrorAval] = useState('');
  const [errorTabela, setErrorTabela] = useState('');

  // Turmas extraídas do CSV de avaliações
  const turmasDisponiveis = useMemo(() => {
    const classes = new Set();
    avaliacoes.forEach(a => {
      if (a.classe_id) classes.add(a.classe_id);
    });
    return Array.from(classes);
  }, [avaliacoes]);

  // --- Parse CSV do Plano Antigo ---
  const handlePlanoUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setPlanoFileName(file.name);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const lines = event.target.result.split('\n').filter(l => l.trim());
        if (lines.length < 2) throw new Error('CSV vazio.');

        const rows = lines.slice(1).map(line => {
          const cols = line.split(';');
          return {
            mes: cols[0]?.trim() || '',
            periodo: cols[1]?.trim() || '',
            numAulas: parseInt(cols[2]?.trim() || '0', 10),
            observacoes: cols[3]?.trim() || '',
            conteudo: cols[4]?.trim() || '',
            metodologia: cols[5]?.trim() || '',
          };
        });

        setPlanoRows(rows);
        setErrorPlano('');
        toast.success(`${rows.length} linhas do plano carregadas.`);
      } catch (err) {
        setErrorPlano(err.message);
        setPlanoRows([]);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  // --- Parse CSV das Avaliações ---
  const handleAvalUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setAvalFileName(file.name);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const lines = event.target.result.split('\n').filter(l => l.trim());
        if (lines.length < 2) throw new Error('CSV vazio.');

        const rows = lines.slice(1).map(line => {
          const cols = line.split(';');
          return {
            classe_id: cols[0]?.trim() || '',
            descricao: cols[1]?.trim() || '',
            etapa_avaliacao_id: cols[2]?.trim() || '',
            tipo_avaliacao_id: cols[3]?.trim() || '',
            data_avaliacao: cols[4]?.trim() || '',
            valor: cols[5]?.trim() || '',
            metodo_calculo: cols[6]?.trim() || '',
            peso: cols[7]?.trim() || '',
          };
        });

        setAvaliacoes(rows);
        if (rows.length > 0 && rows[0].classe_id) {
          setSelectedClasseId(rows[0].classe_id);
        }
        setErrorAval('');
        toast.success(`${rows.length} avaliações carregadas.`);
      } catch (err) {
        setErrorAval(err.message);
        setAvaliacoes([]);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  // --- Parse HTML da tabela do acadêmico ---
  const handleTabelaHtml = (e) => {
    const html = e.target.value;
    if (!html.trim()) {
      setTabelaSemanas([]);
      setErrorTabela('');
      return;
    }

    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');

      const rows = doc.querySelectorAll('tbody tr');
      if (rows.length === 0) {
        throw new Error('Nenhuma linha encontrada na tabela. Certifique-se de copiar o HTML da tabela #tabelaLote.');
      }

      const semanas = [];
      rows.forEach((row) => {
        const mesTd = row.querySelector('.mes-static');
        const mes = mesTd ? mesTd.textContent.trim() : '';

        const inputs = row.querySelectorAll('input[type="number"]');
        let inicio = '', fim = '', numAulas = 0;

        inputs.forEach(input => {
          const name = input.getAttribute('name') || '';
          if (name.includes('[inicio]')) inicio = input.value || '';
          else if (name.includes('[fim]')) fim = input.value || '';
          else if (name.includes('[total_aulas]')) numAulas = parseInt(input.value || '0', 10);
        });

        if (mes || inicio || fim) {
          semanas.push({ mes, inicio, fim, numAulas });
        }
      });

      if (semanas.length === 0) {
        throw new Error('Não foi possível extrair dados das linhas. Verifique o HTML colado.');
      }

      setTabelaSemanas(semanas);
      setErrorTabela('');
      toast.success(`${semanas.length} semanas extraídas da tabela!`);
    } catch (err) {
      setErrorTabela(err.message);
      setTabelaSemanas([]);
    }
  };

  // --- Lógica de combinação ---
  const handleCombinar = () => {
    if (planoRows.length === 0) {
      toast.warning('Importe o CSV do Plano de Ensino primeiro.');
      return;
    }
    if (tabelaSemanas.length === 0) {
      toast.warning('Cole os dados das semanas da tabela nova.');
      return;
    }

    // Filtrar avaliações pela turma selecionada se houver seleção
    const avaliacoesFiltradas = selectedClasseId
      ? avaliacoes.filter(a => a.classe_id === selectedClasseId)
      : avaliacoes;

    // Fila de conteúdo do plano antigo (pulando apenas avaliações/provas explícitas do plano antigo)
    const contentQueue = planoRows
      .filter(row => !isExamLine(row.observacoes))
      .map(row => ({
        conteudo: row.conteudo,
        metodologia: row.metodologia,
        numAulas: row.numAulas,
      }));

    let contentIdx = 0;
    const result = [];

    for (let i = 0; i < tabelaSemanas.length; i++) {
      const semana = tabelaSemanas[i];
      const monthNum = extractMonth(semana.mes);

      // Avaliações que caem nesta semana
      const matchedAvals = avaliacoesFiltradas.filter(av =>
        weekContainsDate(semana.inicio, semana.fim, monthNum, av.data_avaliacao)
      );

      // Classifica avaliações encontradas
      const avalsClassificadas = matchedAvals.map(a => classifyAvaliacao(a.descricao));

      const temProvaOuRec = avalsClassificadas.some(c => c.type === 'PROVA' || c.type === 'RECUPERACAO');
      const temTrabalhoOuOutro = avalsClassificadas.some(c => c.type === 'TRABALHO' || c.type === 'OUTRO');

      // Se tiver PROVA ou RECUPERACAO na semana -> PULA o conteúdo do ano anterior
      if (temProvaOuRec) {
        const conteudos = avalsClassificadas.map(c => c.label);
        result.push({
          mes: semana.mes,
          inicio: semana.inicio,
          fim: semana.fim,
          numAulas: semana.numAulas,
          conteudos,
          tecnicas: ['1'], // Expositiva/dialogada
          recursos: ['19'], // Material impresso
        });
        continue;
      }

      // Para semanas sem Prova/Recuperação (sejam semanas normais, trabalho ou 1 aula EAD),
      // consumimos o próximo conteúdo do ano anterior!
      let baseConteudo = '';
      let parsedMetodologia = { tecnicas: ['1'], recursos: ['15'] };

      if (contentIdx < contentQueue.length) {
        const item = contentQueue[contentIdx];
        baseConteudo = item.conteudo || '';
        parsedMetodologia = parseMetodologia(item.metodologia);
        contentIdx++;
      }

      const listaConteudos = [];
      if (baseConteudo) {
        listaConteudos.push(baseConteudo);
      }

      // Adiciona o sufixo de Trabalho/Atividade se for semana de entrega
      if (temTrabalhoOuOutro) {
        avalsClassificadas.forEach(c => {
          if (c.type === 'TRABALHO' || c.type === 'OUTRO') {
            listaConteudos.push(c.label);
          }
        });
      }

      // Se a semana tiver apenas 1 aula (EAD), adiciona a entrega EAD
      if (semana.numAulas === 1) {
        listaConteudos.push('ultima entrega EAD');
      }

      result.push({
        mes: semana.mes,
        inicio: semana.inicio,
        fim: semana.fim,
        numAulas: semana.numAulas,
        conteudos: listaConteudos.length > 0 ? [listaConteudos.join(', ')] : ['Aula EAD'],
        tecnicas: semana.numAulas === 1 ? ['3'] : (parsedMetodologia.tecnicas.length > 0 ? parsedMetodologia.tecnicas : ['1']),
        recursos: semana.numAulas === 1 ? ['18'] : (parsedMetodologia.recursos.length > 0 ? parsedMetodologia.recursos : ['15']),
      });
    }

    setPropostas(result);
    toast.success(`${result.length} semanas combinadas!`);
  };

  // --- Edição da tabela ---
  const handleEditInicio = (index, value) => {
    setPropostas(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], inicio: value };
      return updated;
    });
  };

  const handleEditConteudo = (index, value) => {
    setPropostas(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], conteudos: [value] };
      return updated;
    });
  };

  const handleToggleTecnica = (index, tecId) => {
    setPropostas(prev => {
      const updated = [...prev];
      const current = [...updated[index].tecnicas];
      const idx = current.indexOf(tecId);
      if (idx >= 0) current.splice(idx, 1);
      else current.push(tecId);
      updated[index] = { ...updated[index], tecnicas: current };
      return updated;
    });
  };

  const handleToggleRecurso = (index, recId) => {
    setPropostas(prev => {
      const updated = [...prev];
      const current = [...updated[index].recursos];
      const idx = current.indexOf(recId);
      if (idx >= 0) current.splice(idx, 1);
      else current.push(recId);
      updated[index] = { ...updated[index], recursos: current };
      return updated;
    });
  };

  // --- Bookmarklet ---
  const bookmarkletUrl = useMemo(() => {
    if (propostas.length === 0) return '';
    return generatePreenchimentoPropostaBookmarkletUrl(propostas);
  }, [propostas]);

  const readableScript = useMemo(() => {
    if (propostas.length === 0) return '';
    return generatePreenchimentoPropostaScript(propostas);
  }, [propostas]);

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PageHeader
        title="Preenchedor de Proposta"
        description="Combine o plano de ensino anterior com as datas de avaliação para preencher a Proposta de Trabalho automaticamente."
      />

      <div className="flex-1 p-6 max-w-[95rem] mx-auto w-full space-y-8">
        {/* Seção 1: Upload dos CSVs */}
        <Card>
          <CardHeader
            icon="1️⃣"
            title="Importar Dados"
            subtitle="Carregue o CSV do plano antigo, o CSV de avaliações e cole as semanas da tabela nova."
          />

          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* CSV do Plano */}
            <div>
              <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">
                📄 CSV do Plano de Ensino (ano anterior)
              </label>
              <input
                type="file"
                accept=".csv"
                className="block w-full text-sm text-slate-500 dark:text-slate-400
                  file:mr-4 file:py-2 file:px-4
                  file:rounded-full file:border-0
                  file:text-sm file:font-semibold
                  file:bg-blue-50 file:text-blue-700
                  dark:file:bg-blue-900/30 dark:file:text-blue-400
                  hover:file:bg-blue-100 dark:hover:file:bg-blue-900/50
                  cursor-pointer border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                onChange={handlePlanoUpload}
              />
              {planoFileName && (
                <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">✓ {planoFileName} ({planoRows.length} linhas)</p>
              )}
              {errorPlano && (
                <p className="mt-1 text-xs text-red-500">{errorPlano}</p>
              )}
            </div>

            {/* CSV das Avaliações */}
            <div>
              <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">
                📋 CSV de Avaliações (datas de provas)
              </label>
              <input
                type="file"
                accept=".csv"
                className="block w-full text-sm text-slate-500 dark:text-slate-400
                  file:mr-4 file:py-2 file:px-4
                  file:rounded-full file:border-0
                  file:text-sm file:font-semibold
                  file:bg-violet-50 file:text-violet-700
                  dark:file:bg-violet-900/30 dark:file:text-violet-400
                  hover:file:bg-violet-100 dark:hover:file:bg-violet-900/50
                  cursor-pointer border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                onChange={handleAvalUpload}
              />
              {avalFileName && (
                <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">✓ {avalFileName} ({avaliacoes.length} avaliações)</p>
              )}
              {turmasDisponiveis.length > 1 && (
                <div className="mt-3">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Selecione a Turma (ID):
                  </label>
                  <select
                    className="w-full p-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500"
                    value={selectedClasseId}
                    onChange={(e) => setSelectedClasseId(e.target.value)}
                  >
                    {turmasDisponiveis.map(cId => (
                      <option key={cId} value={cId}>
                        Turma ID: {cId}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {errorAval && (
                <p className="mt-1 text-xs text-red-500">{errorAval}</p>
              )}
            </div>
          </div>

          {/* Tabela de semanas (HTML paste) */}
          <div className="mt-6">
            <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">
              📅 HTML da Tabela de Proposta de Trabalho
            </label>
            <textarea
              className="w-full h-40 p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-mono text-xs resize-none"
              placeholder='Cole aqui o HTML da tabela <table id="tabelaLote"> da página de Proposta de Trabalho do sistema acadêmico...'
              onChange={handleTabelaHtml}
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Copie o código HTML da tabela de Proposta de Trabalho (Inspecionar Elemento → copiar elemento &#60;table id=&quot;tabelaLote&quot;&#62;).
            </p>
            {errorTabela && (
              <p className="mt-1 text-xs text-red-500">{errorTabela}</p>
            )}
            {tabelaSemanas.length > 0 && (
              <div className="mt-3 p-3 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/50 rounded-lg">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-2">
                  ✓ {tabelaSemanas.length} semanas extraídas:
                </p>
                <div className="flex flex-wrap gap-2">
                  {tabelaSemanas.map((s, i) => (
                    <span key={i} className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium border ${
                      s.numAulas === 1
                        ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800'
                        : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                    }`}>
                      {s.mes} {s.inicio}-{s.fim} ({s.numAulas}h)
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-6">
            <button
              onClick={handleCombinar}
              disabled={planoRows.length === 0 || tabelaSemanas.length === 0}
              className="w-full sm:w-auto px-8 py-3 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white rounded-xl font-semibold transition-all shadow-lg hover:shadow-xl flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v4"/><path d="m16.24 7.76-2.12 2.12"/><path d="M20 12h-4"/><path d="m16.24 16.24-2.12-2.12"/><path d="M12 20v-4"/><path d="m7.76 16.24 2.12-2.12"/><path d="M4 12h4"/><path d="m7.76 7.76 2.12 2.12"/></svg>
              Combinar e Gerar Proposta
            </button>
          </div>
        </Card>

        {/* Seção 3: Tabela editável */}
        {propostas.length > 0 && (
          <Card className="overflow-visible">
            <CardHeader
              icon="📋"
              title="Proposta Gerada"
              subtitle={`${propostas.length} semanas preenchidas. Edite os campos antes de gerar o bookmarklet.`}
            />

            <div className="mt-4 overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800/80">
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">Mês</th>
                    <th className="px-3 py-2 text-center font-semibold text-slate-600 dark:text-slate-300 w-12">Início</th>
                    <th className="px-3 py-2 text-center font-semibold text-slate-600 dark:text-slate-300 w-12">Fim</th>
                    <th className="px-3 py-2 text-center font-semibold text-slate-600 dark:text-slate-300 w-12">Aulas</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Conteúdo</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Técnica</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Recurso</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                  {propostas.map((p, idx) => (
                    <tr key={idx} className={`hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors ${p.numAulas === 1 ? 'bg-amber-50/50 dark:bg-amber-900/10' : ''}`}>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-400 text-xs whitespace-nowrap">{p.mes}</td>
                      <td className="px-3 py-2 text-center">
                        <input
                          type="number"
                          className="w-14 p-1 bg-transparent border border-slate-200 dark:border-slate-700 rounded text-xs text-center focus:ring-1 focus:ring-indigo-500"
                          value={p.inicio}
                          onChange={(e) => handleEditInicio(idx, e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2 text-center text-slate-700 dark:text-slate-300">{p.fim}</td>
                      <td className="px-3 py-2 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${p.numAulas === 1 ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300' : 'bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-300'}`}>
                          {p.numAulas}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <textarea
                          className="w-full min-w-[250px] p-1.5 bg-transparent border border-slate-200 dark:border-slate-700 rounded text-xs focus:ring-1 focus:ring-indigo-500 resize-y"
                          rows={2}
                          value={p.conteudos.join(', ')}
                          onChange={(e) => handleEditConteudo(idx, e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {Object.entries(TECNICA_LABELS).map(([id, label]) => (
                            <button
                              key={id}
                              onClick={() => handleToggleTecnica(idx, id)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors border ${
                                p.tecnicas.includes(id)
                                  ? 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-900/50 dark:text-blue-300 dark:border-blue-700'
                                  : 'bg-slate-50 text-slate-400 border-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700 hover:text-slate-600'
                              }`}
                              title={label}
                            >
                              {label.length > 12 ? label.slice(0, 12) + '…' : label}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {Object.entries(RECURSO_LABELS).map(([id, label]) => (
                            <button
                              key={id}
                              onClick={() => handleToggleRecurso(idx, id)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors border ${
                                p.recursos.includes(id)
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-700'
                                  : 'bg-slate-50 text-slate-400 border-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700 hover:text-slate-600'
                              }`}
                              title={label}
                            >
                              {label.length > 12 ? label.slice(0, 12) + '…' : label}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* Seção 4: Bookmarklet */}
        {propostas.length > 0 && (
          <Card>
            <CardHeader icon="2️⃣" title="Usar o Bookmarklet" />

            <div className="mt-4 p-4 text-sm text-amber-800 rounded-lg bg-amber-50 dark:bg-amber-900/20 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50 mb-6">
              <div className="flex gap-3">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg>
                <div>
                  <p className="font-semibold">⚠️ Não use o Console (F12)!</p>
                  <p className="mt-1 opacity-90">O sistema acadêmico do IFMS detecta o DevTools aberto e bloqueia saves com erro 403. Use o bookmarklet abaixo arrastando para a barra de favoritos.</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <BookmarkletLink
                bookmarkletUrl={bookmarkletUrl}
                icon="⭐"
                title="Preencher Proposta"
                description="Arraste para a barra de favoritos"
                color="indigo"
              />

              <div className="bg-slate-50 dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-700">
                <h3 className="text-sm font-semibold mb-3 text-slate-800 dark:text-slate-200">Como usar:</h3>
                <ol className="text-sm text-slate-600 dark:text-slate-400 space-y-2 list-decimal list-inside">
                  <li>Arraste o botão ao lado para a barra de favoritos.</li>
                  <li>Abra a página de <strong>Proposta de Trabalho</strong> no sistema acadêmico.</li>
                  <li><strong>Feche o DevTools</strong> (F12) se estiver aberto.</li>
                  <li>Clique no favorito na sua barra.</li>
                  <li>Aguarde o preenchimento automático.</li>
                  <li>Revise os dados e clique em <strong>Salvar</strong>.</li>
                </ol>
              </div>
            </div>

            <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700">
              <CodeBlock code={readableScript} title="Ver código completo do script" />
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
