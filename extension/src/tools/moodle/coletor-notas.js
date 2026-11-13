import { h, mount, toast, card, downloadText } from '../../lib/dom.js';
import * as store from '../../lib/store.js';
import { toCsv, normalizeText } from '../../lib/csv.js';
import { requireTab, runIsolated } from '../../lib/tabs.js';
import { confirmInline } from '../../lib/ui.js';
import { collectGrades } from '../../injected/moodle.js';

export default {
  id: 'coletor-notas',
  site: 'moodle',
  icon: '📥',
  title: 'Coletor de Notas',
  description: 'Lê o Relatório do avaliador e exporta a planilha completa.',
  hint: 'Abra Notas → "Relatório do avaliador" da disciplina.',
  isHere: (url) => /\/grade\/report\/grader\//.test(url),

  render(root, ctx) {
    let grades = null;
    let query = '';
    let sortCol = null;
    let sortDir = 'asc';

    const collectBtn = h('button', { class: 'btn primary block', onclick: collect }, 'Coletar notas desta página');
    const dataBox = h('div');

    async function collect() {
      const tab = await requireTab('moodle');
      if (!tab) return;
      collectBtn.disabled = true;
      try {
        const result = await runIsolated(tab.id, collectGrades);
        await store.set('moodleGrades', result);
        toast.success(`${result.data.length} alunos coletados!`);
      } catch (err) {
        toast.error(err.message);
      } finally {
        collectBtn.disabled = false;
      }
    }

    function filteredRows() {
      let rows = grades.data;
      const q = normalizeText(query);
      if (q) rows = rows.filter(row => row.some(cell => normalizeText(cell).includes(q)));
      if (sortCol !== null) {
        rows = [...rows].sort((a, b) => {
          const va = a[sortCol] || '';
          const vb = b[sortCol] || '';
          const na = parseFloat(va.replace(',', '.'));
          const nb = parseFloat(vb.replace(',', '.'));
          const cmp = !isNaN(na) && !isNaN(nb) ? na - nb : va.localeCompare(vb, 'pt-BR');
          return sortDir === 'asc' ? cmp : -cmp;
        });
      }
      return rows;
    }

    const tableBox = h('div', { class: 'table-wrap mt' });
    function renderTable() {
      const rows = filteredRows();
      mount(tableBox, h('table', null,
        h('thead', null, h('tr', null,
          h('th', null, '#'),
          grades.headers.map((header, idx) => h('th', {
            class: 'sortable',
            title: 'Ordenar',
            onclick: () => {
              if (sortCol === idx) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
              else { sortCol = idx; sortDir = 'asc'; }
              renderTable();
            },
          }, header, sortCol === idx ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '')),
        )),
        h('tbody', null, rows.length
          ? rows.map((row, i) => h('tr', null, h('td', { class: 'muted' }, i + 1), row.map(cell => h('td', null, cell))))
          : h('tr', null, h('td', { colspan: grades.headers.length + 1, class: 'empty' }, 'Nenhum resultado.'))),
      ));
    }

    function renderData() {
      if (!grades) {
        mount(dataBox, card(null, h('div', { class: 'empty' }, 'Nenhuma nota coletada ainda.')));
        return;
      }
      const clearBtn = h('button', { class: 'btn sm danger' }, 'Limpar');
      clearBtn.addEventListener('click', async () => {
        if (await confirmInline(clearBtn, 'Apagar as notas coletadas?', 'Apagar')) {
          await store.remove('moodleGrades');
        }
      });
      mount(dataBox, card({ step: 2, title: 'Planilha de notas' },
        h('p', { class: 'hint' },
          `${grades.data.length} alunos`,
          grades.courseName ? ` · ${grades.courseName}` : '',
          grades.timestamp ? ` · coletado em ${new Date(grades.timestamp).toLocaleString('pt-BR')}` : ''),
        h('div', { class: 'row' },
          h('input', { type: 'text', class: 'grow', placeholder: 'Pesquisar aluno…', value: query, oninput: (e) => { query = e.target.value; renderTable(); } }),
          h('button', {
            class: 'btn sm',
            onclick: () => {
              downloadText('notas_moodle.csv', toCsv(grades.headers, grades.data));
              toast.success('CSV exportado!');
            },
          }, 'Exportar CSV'),
          clearBtn,
        ),
        tableBox,
        h('p', { class: 'hint mt' }, 'As notas ficam salvas e podem ser usadas no Preenchedor de Notas do Acadêmico.'),
      ));
      renderTable();
    }

    mount(root,
      card({ step: 1, title: 'Coletar' },
        h('p', { class: 'hint' }, 'Na página do Relatório do avaliador, clique abaixo. Não precisa mais copiar e colar nada.'),
        collectBtn,
      ),
      dataBox,
    );

    store.get('moodleGrades').then(v => { grades = v; renderData(); });
    ctx.onDestroy(store.watch('moodleGrades', v => { grades = v; renderData(); }));
  },
};
