import { h, mount, toast, card, field, fileButton } from '../../lib/dom.js';
import * as store from '../../lib/store.js';
import { requireTab, runIsolated } from '../../lib/tabs.js';
import { nameList } from '../../lib/components.js';
import { parseNotasCsv, formatNota } from '../../lib/academico-logic.js';
import { pickColumnsAndFillGrades } from '../../injected/academico.js';

/** Uma coluna das notas coletadas do Moodle → { NOME: '7,5' } (vírgula decimal). */
function gradesFromMoodle(moodle, colIndex) {
  const grades = {};
  for (const row of moodle.data) {
    const nome = String(row[0] || '').trim();
    const raw = String(row[colIndex] ?? '').trim();
    if (!nome || raw === '' || raw === '-') continue;
    const num = parseFloat(raw.replace(',', '.'));
    if (isNaN(num)) continue;
    grades[nome.toUpperCase()] = formatNota(String(num));
  }
  return grades;
}

const MODE_KEY = 'notasAcademicoModo';

export default {
  id: 'preenchedor-notas-academico',
  site: 'academico',
  icon: '🧮',
  title: 'Preenchedor de Notas',
  description: 'Preenche uma ou várias colunas de notas do diário pelo nome do aluno.',
  hint: 'Abra a página de lançamento de notas do diário.',
  isHere: () => false,

  render(root, ctx) {
    let columns = []; // [{ label, grades }]
    let moodle = null;
    let mode = 'ask';
    try { mode = localStorage.getItem(MODE_KEY) || 'ask'; } catch { /* padrão */ }

    const columnsBox = h('div');
    const moodleBox = h('div');
    const result = h('div');
    const paste = h('textarea', { rows: 4, placeholder: 'Nome;AV1;AV2\nMARIA SILVA;8,5;7\n…' });
    const fillBtn = h('button', { class: 'btn primary block', disabled: true, onclick: fill }, 'Escolher onde começar e preencher');

    // ---------- Colunas carregadas ----------
    function setColumns(cols, source) {
      columns = cols;
      renderColumns();
      if (cols.length) toast.success(`${cols.length} coluna(s) carregada(s) de ${source}.`);
    }

    function move(i, delta) {
      const j = i + delta;
      if (j < 0 || j >= columns.length) return;
      [columns[i], columns[j]] = [columns[j], columns[i]];
      renderColumns();
    }

    function renderColumns() {
      fillBtn.disabled = columns.length === 0;
      fillBtn.textContent = columns.length > 1
        ? `Escolher onde começar e preencher ${columns.length} colunas`
        : 'Escolher a coluna e preencher';
      if (!columns.length) {
        mount(columnsBox, h('p', { class: 'hint' }, 'Nenhuma coluna carregada.'));
        return;
      }
      mount(columnsBox,
        h('div', { class: 'small muted', style: { margin: '8px 0 4px' } }, 'Ordem de preenchimento (da esquerda para a direita na página):'),
        h('table', null, h('tbody', null, columns.map((c, i) => h('tr', null,
          h('td', { class: 'muted' }, i + 1),
          h('td', { style: { width: '100%' } }, c.label, h('span', { class: 'muted small' }, ` · ${Object.keys(c.grades).length} notas`)),
          h('td', { style: { whiteSpace: 'nowrap' } },
            h('button', { class: 'btn sm', title: 'Subir', disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
            ' ',
            h('button', { class: 'btn sm', title: 'Descer', disabled: i === columns.length - 1, onclick: () => move(i, 1) }, '↓'),
            ' ',
            h('button', { class: 'btn sm', title: 'Remover', onclick: () => { columns.splice(i, 1); renderColumns(); } }, '✕'),
          ),
        )))),
      );
    }

    // ---------- Fonte: Moodle ----------
    function renderMoodle() {
      if (!moodle?.data?.length) {
        mount(moodleBox, h('p', { class: 'hint' }, 'Colete as notas no Moodle (Coletor de Notas) para usá-las aqui sem CSV.'));
        return;
      }
      const checks = moodle.headers
        .map((hd, i) => (i < 2 ? null : { i, hd, input: h('input', { type: 'checkbox' }) }))
        .filter(Boolean);
      mount(moodleBox,
        h('p', { class: 'hint' }, `Notas coletadas do Moodle${moodle.courseName ? ` (${moodle.courseName})` : ''}: marque as colunas.`),
        h('div', { style: { maxHeight: '160px', overflow: 'auto' } },
          checks.map(c => h('label', { class: 'check' }, c.input, h('span', null, c.hd)))),
        h('button', {
          class: 'btn sm mt',
          onclick: () => {
            const chosen = checks.filter(c => c.input.checked);
            if (!chosen.length) return toast.warning('Marque ao menos uma coluna.');
            setColumns(chosen.map(c => ({ label: c.hd, grades: gradesFromMoodle(moodle, c.i) }))
              .filter(c => Object.keys(c.grades).length > 0), 'Moodle');
          },
        }, 'Usar colunas marcadas'),
      );
    }

    // ---------- Preencher ----------
    async function fill() {
      if (!columns.length) return;
      const tab = await requireTab('academico');
      if (!tab) return;
      fillBtn.disabled = true;
      const first = columns[0].label;
      mount(result, h('div', { class: 'banner mt' },
        `👉 Na página, clique no campo de nota onde vai "${first}".`,
        columns.length > 1
          ? (mode === 'auto' ? ' As outras colunas seguem nos próximos campos de nota.' : ' Depois a página pede o lugar de cada coluna.')
          : '',
        ' (Esc para parar)'));
      try {
        const res = await runIsolated(tab.id, pickColumnsAndFillGrades, [columns, mode]);
        const total = res.colunas.reduce((s, c) => s + c.preenchidos, 0);
        mount(result,
          h('div', { class: `banner ${res.cancelled || res.colunas.some(c => c.pulada) ? 'warn' : 'ok'} mt` },
            `${res.cancelled ? 'Parado antes do fim. ' : ''}✅ ${total} notas preenchidas. Confira e salve no sistema.`),
          h('table', { class: 'mt' }, h('tbody', null, res.colunas.map(c => h('tr', null,
            h('td', null, c.label),
            h('td', { class: 'muted' }, c.pulada ? (c.motivo || 'pulada') : `→ ${c.coluna}`),
            h('td', { style: { textAlign: 'right' } }, c.pulada ? '—' : c.preenchidos),
          )))),
          res.pendentes?.length ? h('p', { class: 'hint mt' }, `Não preenchidas: ${res.pendentes.join(', ')}`) : null,
          res.colunas.filter(c => c.semNota?.length).map(c => nameList(`Sem nota em "${c.label}"`, c.semNota)),
        );
        if (total) toast.success(`${total} notas preenchidas.`);
      } catch (err) {
        mount(result, h('div', { class: 'banner err mt' }, err.message));
      } finally {
        fillBtn.disabled = columns.length === 0;
      }
    }

    const loadText = (text, source) => {
      try {
        setColumns(parseNotasCsv(text), source);
      } catch (err) {
        toast.error(err.message);
      }
    };

    const modeRadio = (value, title, desc) => h('label', { class: 'check' },
      h('input', {
        type: 'radio', name: 'modo-notas', checked: mode === value,
        onchange: () => { mode = value; try { localStorage.setItem(MODE_KEY, value); } catch { /* ok */ } },
      }),
      h('span', null, title, h('small', null, desc)));

    mount(root,
      card({ step: 1, title: 'Notas' },
        moodleBox,
        h('hr'),
        h('div', { class: 'row' },
          fileButton('Carregar CSV', '.csv,text/csv', (text, file) => loadText(text, file.name)),
          h('span', { class: 'muted small' }, 'Nome;AV1;AV2;… (uma coluna por nota)'),
        ),
        h('div', { class: 'mt' }, field('…ou cole o CSV', paste)),
        h('button', { class: 'btn sm', onclick: () => loadText(paste.value, 'texto colado') }, 'Usar texto colado'),
        columnsBox,
      ),
      card({ step: 2, title: 'Preencher' },
        h('p', { class: 'hint' }, 'As notas vão com vírgula (ex.: 7,5). Você clica no campo onde começa a primeira coluna; o aluno é encontrado pelo nome.'),
        modeRadio('ask', 'Perguntar onde vai cada coluna', 'Depois de cada coluna, a página pede o clique da próxima (dá para pular).'),
        modeRadio('auto', 'Preencher as colunas seguintes', 'As próximas colunas vão para os campos de nota à direita, na ordem da lista.'),
        fillBtn,
        result,
      ),
    );

    renderColumns();
    store.get('moodleGrades').then(v => { moodle = v; renderMoodle(); });
    ctx.onDestroy(store.watch('moodleGrades', v => { moodle = v; renderMoodle(); }));
  },
};
