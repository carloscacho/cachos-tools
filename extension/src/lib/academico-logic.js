/**
 * Lógica pura do Sistema Acadêmico (sem DOM/chrome), portada das páginas
 * src/app/academico/* do Cacho's Tools.
 */
import { csvLines, csvRows, normalizeText } from './csv.js';

// ---------- IDs do sistema ----------

export const ETAPAS = { PARCIAL_1: '176', RECUPERACAO_1: '179', PARCIAL_2: '177', RECUPERACAO_2: '178' };
export const TIPOS = { TRABALHOS: '2', SEMINARIOS: '3', PROVA_ESCRITA: '16', PROVA_ORAL: '17', LISTA_EXERCICIOS: '21', PROJETO: '23' };

export const ETAPA_LABELS = { '176': 'Parcial 1', '179': 'Recuperação 1', '177': 'Parcial 2', '178': 'Recuperação 2' };
export const TIPO_LABELS = {
  '2': 'Trabalhos', '3': 'Seminários', '4': 'Outros', '15': 'Auto Avaliação', '16': 'Prova Escrita',
  '17': 'Prova Oral', '18': 'Prova Prática', '19': 'Relatório', '20': 'Produção de Texto',
  '21': 'Lista de Exercícios', '22': 'Atividade Prática', '23': 'Projeto', '24': 'Portifólio',
};
export const METODO_LABELS = { '0': 'Soma', '1': 'Média Ponderada' };

export const TECNICA_LABELS = {
  '2': 'Aula prática', '8': 'Debate', '6': 'Dramatização', '9': 'Estudo de caso', '3': 'Estudo dirigido',
  '1': 'Expositiva/dialogada', '25': 'Extensão', '13': 'Júri simulado', '11': 'Painel integrado',
  '7': 'Palestra', '5': 'Pesquisa', '10': 'Seminário', '4': 'Trabalho em grupo', '12': 'Visita técnica',
};
export const RECURSO_LABELS = {
  '24': 'Biblioteca', '21': 'Ficha avaliativa', '22': 'Filme', '18': 'Laboratório', '20': 'Livro didático',
  '16': 'Lousa Digital', '23': 'Material concreto específico', '19': 'Material impresso',
  '15': 'Projetor multimídia', '14': 'Quadro branco/canetão', '17': 'TV, DVD',
};

const TECNICA_MAP = {
  'aula pratica': '2', 'debate': '8', 'dramatizacao': '6', 'estudo de caso': '9', 'estudo dirigido': '3',
  'expositiva': '1', 'dialogada': '1', 'expositiva/dialogada': '1', 'extensao': '25', 'juri simulado': '13',
  'painel integrado': '11', 'palestra': '7', 'pesquisa': '5', 'seminario': '10', 'trabalho em grupo': '4',
  'visita tecnica': '12',
};
const RECURSO_MAP = {
  'biblioteca': '24', 'ficha avaliativa': '21', 'filme': '22', 'laboratorio': '18', 'livro didatico': '20',
  'lousa digital': '16', 'material concreto': '23', 'material impresso': '19', 'apostila': '19',
  'projetor': '15', 'multimidia': '15', 'quadro branco': '14', 'canetao': '14', 'tv': '17', 'dvd': '17',
};
const EXAM_KEYWORDS = ['prova', 'rec ', 'recuper', 'avalia'];

// ---------- Datas (dd/mm/aaaa) ----------

export function formatDate(date) {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}/${date.getFullYear()}`;
}

export function addDays(dateStr, days) {
  const [d, m, y] = dateStr.split('/').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  return formatDate(date);
}

export function getNextSaturday(dateStr) {
  const [d, m, y] = dateStr.split('/').map(Number);
  const date = new Date(y, m - 1, d);
  const daysUntilSaturday = (6 - date.getDay() + 7) % 7 || 7;
  date.setDate(date.getDate() + daysUntilSaturday);
  return formatDate(date);
}

/** "2026-03-15" → "15/03/2026" */
export function inputToDate(value) {
  if (!value) return '';
  const [y, m, d] = value.split('-');
  return `${d}/${m}/${y}`;
}

/** "15/03/2026" → "2026-03-15" */
export function dateToInput(value) {
  if (!value) return '';
  const [d, m, y] = value.split('/');
  return `${y}-${m}-${d}`;
}

// ---------- Gerador de Avaliações ----------

/** Calendário padrão de avaliações de uma turma a partir das datas das provas B1 e B2 (dd/mm/aaaa). */
export function generateAvaliacoes(classeId, dataProvaB1, dataProvaB2) {
  const av = (descricao, etapa, tipo, data, valor, metodo, peso) => ({
    classe_id: classeId,
    descricao,
    etapa_avaliacao_id: etapa,
    tipo_avaliacao_id: tipo,
    data_avaliacao: data,
    valor,
    metodo_calculo: metodo,
    peso,
  });
  const dataAT2 = addDays(dataProvaB2, 7);
  return [
    // 1º Bimestre
    av('Atividades EAD', ETAPAS.PARCIAL_1, TIPOS.LISTA_EXERCICIOS, addDays(dataProvaB1, -7), '10', '1', '4'),
    av('Prova B1', ETAPAS.PARCIAL_1, TIPOS.PROVA_ESCRITA, dataProvaB1, '10', '1', '3'),
    av('AT 1Bim', ETAPAS.PARCIAL_1, TIPOS.TRABALHOS, addDays(dataProvaB1, 7), '10', '1', '3'),
    av('Rec 1B', ETAPAS.RECUPERACAO_1, TIPOS.PROVA_ORAL, addDays(dataProvaB1, 14), '10', '0', ''),
    // 2º Bimestre ("Atividades EAD " com espaço, como no sistema original, para diferenciar da B1)
    av('Atividades EAD ', ETAPAS.PARCIAL_2, TIPOS.LISTA_EXERCICIOS, addDays(dataProvaB2, -7), '10', '1', '4'),
    av('Prova B2', ETAPAS.PARCIAL_2, TIPOS.PROVA_ESCRITA, dataProvaB2, '10', '1', '3'),
    av('AT 2Bim', ETAPAS.PARCIAL_2, TIPOS.PROJETO, dataAT2, '10', '1', '3'),
    av('Ponto Extra', ETAPAS.PARCIAL_2, TIPOS.SEMINARIOS, getNextSaturday(dataAT2), '1', '0', ''),
    av('Rec 2B', ETAPAS.RECUPERACAO_2, TIPOS.PROVA_ORAL, addDays(dataProvaB2, 14), '10', '0', ''),
  ];
}

export const AVALIACOES_HEADER = ['classe_id', 'descricao', 'etapa_avaliacao_id', 'tipo_avaliacao_id', 'data_avaliacao', 'valor', 'metodo_calculo', 'peso'];

export function parseAvaliacoesCsv(text) {
  return csvRows(text)
    .filter(cols => cols.length >= 7)
    .map(cols => ({
      classe_id: cols[0].trim(),
      descricao: cols[1].trim(),
      etapa_avaliacao_id: cols[2].trim(),
      tipo_avaliacao_id: cols[3].trim(),
      data_avaliacao: cols[4].trim(),
      valor: cols[5].trim(),
      metodo_calculo: cols[6].trim(),
      peso: cols[7]?.trim() || '',
    }));
}

// ---------- Plano de Ensino ----------

export const PLANO_HEADER = ['Mês', 'Período em dias', 'Nº aulas', 'Observações', 'Conteúdo a ser desenvolvido', 'Metodologia'];

export function parsePlanoCsv(text) {
  return csvRows(text).map(cols => ({
    mes: cols[0]?.trim() || '',
    periodo: cols[1]?.trim() || '',
    numAulas: parseInt(cols[2]?.trim() || '0', 10) || 0,
    observacoes: cols[3]?.trim() || '',
    conteudo: cols[4]?.trim() || '',
    metodologia: cols[5]?.trim() || '',
  }));
}

export function planoToRows(plano) {
  return plano.map(r => [r.mes, r.periodo, r.numAulas, r.observacoes, r.conteudo, r.metodologia]);
}

// ---------- Notas (Nome;Nota1;Nota2;...) ----------

/** Nota no formato do Sistema Acadêmico: vírgula decimal ("7.5" → "7,5"). */
export function formatNota(value) {
  return String(value ?? '').trim().replace('.', ',');
}

/**
 * CSV "Nome;AV1;AV2;..." (cabeçalho na 1ª linha) → colunas de notas.
 * @returns {{ label: string, grades: Record<string, string> }[]}
 */
export function parseNotasCsv(text) {
  const lines = csvLines(text);
  if (lines.length < 2) throw new Error('O CSV parece estar vazio ou não tem dados suficientes.');
  const header = lines[0].split(';').map(s => s.trim());
  const width = Math.max(...lines.map(l => l.split(';').length));
  const columns = [];
  for (let c = 1; c < width; c++) {
    columns.push({ label: header[c] || `Coluna ${c}`, grades: {} });
  }
  lines.slice(1).forEach(line => {
    const cols = line.split(';');
    const name = (cols[0] || '').trim().toUpperCase();
    if (!name) return;
    columns.forEach((col, i) => {
      const raw = (cols[i + 1] || '').trim();
      if (raw !== '' && raw !== '-') col.grades[name] = formatNota(raw);
    });
  });
  const valid = columns.filter(c => Object.keys(c.grades).length > 0);
  if (valid.length === 0) throw new Error('Nenhum dado válido (Nome;Nota) foi encontrado no CSV.');
  return valid;
}

// ---------- Proposta de Trabalho ----------

export function parseMetodologia(text) {
  const n = normalizeText(text);
  const tecnicas = new Set();
  const recursos = new Set();
  for (const [key, id] of Object.entries(TECNICA_MAP)) if (n.includes(key)) tecnicas.add(id);
  for (const [key, id] of Object.entries(RECURSO_MAP)) if (n.includes(key)) recursos.add(id);
  return { tecnicas: [...tecnicas], recursos: [...recursos] };
}

function isExamLine(observacoes) {
  const n = normalizeText(observacoes);
  return EXAM_KEYWORDS.some(kw => n.includes(kw));
}

function extractMonth(mesText) {
  const match = String(mesText || '').match(/^(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

export function weekContainsDate(weekStart, weekEnd, month, dateStr) {
  if (!dateStr) return false;
  const parts = dateStr.split('/');
  if (parts.length < 2) return false;
  const dd = parseInt(parts[0], 10);
  const mm = parseInt(parts[1], 10);
  const start = parseInt(weekStart, 10);
  const end = parseInt(weekEnd, 10);
  if (isNaN(start) || isNaN(end) || isNaN(dd) || isNaN(mm)) return false;
  if (start <= end) return mm === month && dd >= start && dd <= end;
  // Semana que vira o mês (ex.: 28 de agosto a 01 de setembro)
  const nextMonth = (month % 12) + 1;
  return (mm === month && dd >= start) || (mm === nextMonth && dd <= end);
}

export function classifyAvaliacao(descricao) {
  const n = normalizeText(descricao);
  if (n.includes('rec')) {
    const is2 = n.includes('2') || n.includes('2b');
    return { type: 'RECUPERACAO', label: is2 ? 'Recuperação do 2º Bimestre' : 'Recuperação do 1º Bimestre' };
  }
  if (n.includes('prova')) return { type: 'PROVA', label: descricao + '. Os conteúdos da prova será' };
  if (n.includes('at ') || n.includes('trabalho') || n.includes('atividade')) {
    const is2 = n.includes('2') || n.includes('2b');
    return { type: 'TRABALHO', label: is2 ? 'Entrega da Atividade do 2º Bimestre' : 'Entrega da Atividade do 1º Bimestre' };
  }
  if (n.includes('ead')) return { type: 'EAD', label: descricao };
  return { type: 'OUTRO', label: descricao };
}

/**
 * Combina o plano do ano anterior + avaliações da turma + semanas da tabela nova.
 * Semanas com prova/recuperação recebem só a avaliação; as demais consomem o
 * próximo conteúdo do plano antigo.
 */
export function combinarProposta(planoRows, avaliacoes, semanas) {
  const contentQueue = planoRows
    .filter(row => !isExamLine(row.observacoes))
    .map(row => ({ conteudo: row.conteudo, metodologia: row.metodologia }));

  let contentIdx = 0;
  const result = [];

  for (const semana of semanas) {
    const month = extractMonth(semana.mes);
    const classificadas = avaliacoes
      .filter(av => weekContainsDate(semana.inicio, semana.fim, month, av.data_avaliacao))
      .map(a => classifyAvaliacao(a.descricao));

    const temProvaOuRec = classificadas.some(c => c.type === 'PROVA' || c.type === 'RECUPERACAO');
    const temTrabalhoOuOutro = classificadas.some(c => c.type === 'TRABALHO' || c.type === 'OUTRO');

    if (temProvaOuRec) {
      result.push({
        ...semana,
        conteudos: classificadas.map(c => c.label),
        tecnicas: ['1'], // Expositiva/dialogada
        recursos: ['19'], // Material impresso
      });
      continue;
    }

    let baseConteudo = '';
    let metodologia = { tecnicas: ['1'], recursos: ['15'] };
    if (contentIdx < contentQueue.length) {
      const item = contentQueue[contentIdx++];
      baseConteudo = item.conteudo || '';
      metodologia = parseMetodologia(item.metodologia);
    }

    const lista = [];
    if (baseConteudo) lista.push(baseConteudo);
    if (temTrabalhoOuOutro) {
      classificadas.forEach(c => {
        if (c.type === 'TRABALHO' || c.type === 'OUTRO') lista.push(c.label);
      });
    }
    if (semana.numAulas === 1) lista.push('ultima entrega EAD');

    const ead = semana.numAulas === 1;
    result.push({
      ...semana,
      conteudos: lista.length > 0 ? [lista.join(', ')] : ['Aula EAD'],
      tecnicas: ead ? ['3'] : (metodologia.tecnicas.length > 0 ? metodologia.tecnicas : ['1']),
      recursos: ead ? ['18'] : (metodologia.recursos.length > 0 ? metodologia.recursos : ['15']),
    });
  }
  return result;
}
