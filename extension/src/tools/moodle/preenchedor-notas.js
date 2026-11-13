import { h, mount, toast, card, fileButton } from '../../lib/dom.js';
import { csvLines } from '../../lib/csv.js';
import { requireTab, runIsolated } from '../../lib/tabs.js';
import { nameList } from '../../lib/components.js';
import { fillMoodleGrades } from '../../injected/moodle.js';

/** CSV do Avaliador: nome;nota;comentario[;plagio] (cabeçalho na 1ª linha). */
function parseGradesCsv(text) {
  const lines = csvLines(text);
  if (lines.length < 2) throw new Error('O CSV parece estar vazio ou inválido.');
  const rows = [];
  for (const line of lines.slice(1)) {
    const parts = line.split(';');
    if (parts.length < 2 || !parts[0].trim()) continue;
    rows.push({ nome: parts[0].trim(), nota: parts[1].trim(), comentario: (parts[2] || '').trim() });
  }
  if (rows.length === 0) throw new Error('Nenhuma linha válida (nome;nota;comentario).');
  return rows;
}

export default {
  id: 'preenchedor-notas',
  site: 'moodle',
  icon: '✅',
  title: 'Preenchedor de Notas',
  description: 'Lança notas e comentários do CSV na Avaliação rápida da tarefa.',
  hint: 'Abra a tarefa → "Ver todos os envios" e ative a "Avaliação rápida".',
  isHere: (url) => /\/mod\/assign\/view\.php/.test(url) && /action=grading/.test(url),

  render(root) {
    let rows = null;
    const preview = h('div');
    const result = h('div');
    const paste = h('textarea', { rows: 4, placeholder: 'nome;nota;comentario\nMaria Silva;8,5;Bom trabalho\n…' });
    const fillBtn = h('button', { class: 'btn primary block', disabled: true, onclick: fill }, 'Preencher nesta página');

    function load(text, source) {
      try {
        rows = parseGradesCsv(text);
        fillBtn.disabled = false;
        mount(preview, h('div', { class: 'banner ok' }, `${rows.length} alunos carregados de ${source}.`),
          h('div', { class: 'table-wrap' }, h('table', null,
            h('thead', null, h('tr', null, h('th', null, 'Nome'), h('th', null, 'Nota'), h('th', null, 'Comentário'))),
            h('tbody', null, rows.map(r => h('tr', null, h('td', null, r.nome), h('td', null, r.nota), h('td', { class: 'muted' }, r.comentario)))),
          )));
      } catch (err) {
        rows = null;
        fillBtn.disabled = true;
        mount(preview, h('div', { class: 'banner err' }, err.message));
      }
    }

    async function fill() {
      const tab = await requireTab('moodle');
      if (!tab || !rows) return;
      fillBtn.disabled = true;
      try {
        const res = await runIsolated(tab.id, fillMoodleGrades, [rows]);
        mount(result,
          h('div', { class: 'banner ok mt' },
            `✅ ${res.preenchidos} alunos preenchidos`,
            res.penalidades ? ` (${res.penalidades} com desconto por atraso)` : '',
            '. Agora role a página até o fim e clique em "Salvar todas as avaliações rápidas".'),
          nameList('Alunos da página sem nota no CSV', res.naoEncontrados),
        );
        toast.success(`${res.preenchidos} notas preenchidas.`);
      } catch (err) {
        mount(result, h('div', { class: 'banner err mt' }, err.message));
      } finally {
        fillBtn.disabled = false;
      }
    }

    mount(root,
      card({ step: 1, title: 'Notas' },
        h('p', { class: 'hint' }, 'Use o CSV exportado pelo Avaliador (nome;nota;comentario). Atrasos descontam 5 pontos por dia, com aviso no comentário.'),
        h('div', { class: 'row' },
          fileButton('Carregar CSV', '.csv,text/csv', (text, file) => load(text, file.name)),
          h('span', { class: 'muted small' }, 'ou cole abaixo'),
        ),
        h('div', { class: 'mt' }, paste),
        h('button', { class: 'btn sm mt', onclick: () => load(paste.value, 'texto colado') }, 'Usar texto colado'),
        h('div', { class: 'mt' }, preview),
      ),
      card({ step: 2, title: 'Preencher' },
        h('p', { class: 'hint' }, 'Os campos são preenchidos, mas nada é salvo sozinho: confira e salve no Moodle.'),
        fillBtn,
        result,
      ),
    );
  },
};
