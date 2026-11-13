import { h, mount, toast, card, checkbox, fileButton } from '../../lib/dom.js';
import * as store from '../../lib/store.js';
import { requireTab, runIsolated, createRunner } from '../../lib/tabs.js';
import { confirmInline } from '../../lib/ui.js';
import { parsePlanoCsv } from '../../lib/academico-logic.js';
import { fillDiario } from '../../injected/academico.js';

export default {
  id: 'preenchedor-diario',
  site: 'academico',
  icon: '📅',
  title: 'Preenchedor de Diário',
  description: 'Preenche o conteúdo de cada aula do diário a partir do plano.',
  hint: 'Abra a página de Aulas do diário (com os botões de editar conteúdo).',
  isHere: (url) => /diario\/\d+/.test(url) && !/avaliac/i.test(url),

  render(root, ctx) {
    let autoSave = true;
    let plano = null;
    const planBox = h('div');
    const runner = createRunner();
    const result = h('div');
    const runBtn = h('button', { class: 'btn primary block', onclick: run }, 'Preencher diário');

    const items = () => (plano?.rows || [])
      .filter(r => r.numAulas > 0)
      .map(r => ({ numAulas: r.numAulas, conteudo: r.conteudo }));

    function render() {
      const list = items();
      runBtn.disabled = list.length === 0;
      if (list.length === 0) {
        mount(planBox, h('div', { class: 'banner warn' }, 'Nenhum plano salvo. Use o Coletor de Plano ou importe o CSV.'));
        return;
      }
      const total = list.reduce((s, i) => s + i.numAulas, 0);
      mount(planBox,
        h('div', { class: 'banner ok' }, `Plano com ${list.length} conteúdos para ${total} aulas.`),
        h('div', { class: 'table-wrap' }, h('table', null,
          h('thead', null, h('tr', null, h('th', null, 'Aulas'), h('th', null, 'Conteúdo'))),
          h('tbody', null, list.map(i => h('tr', null, h('td', null, i.numAulas), h('td', null, i.conteudo)))),
        )),
      );
    }

    async function run() {
      const list = items();
      if (list.length === 0) return;
      const tab = await requireTab('academico');
      if (!tab) return;
      const ok = await confirmInline(runBtn,
        `Preencher as aulas do diário aberto${autoSave ? ' e salvar cada uma' : ''}? Conteúdos já preenchidos serão substituídos.`,
        'Preencher');
      if (!ok) return;
      mount(result);
      const res = await runner.run(tab, (runId) => runIsolated(tab.id, fillDiario, [runId, list, autoSave]), { label: 'Preenchendo diário…' });
      if (res) {
        mount(result, h('div', { class: `banner ${res.falhas || res.cancelled ? 'warn' : 'ok'} mt` },
          `${res.cancelled ? 'Cancelado. ' : ''}✅ ${res.sucessos} aula(s) preenchida(s)` +
          (res.falhas ? ` · ❌ ${res.falhas} falha(s)` : '') +
          (autoSave ? '' : ' · Lembre-se de salvar cada aula manualmente.')));
      }
    }

    mount(root,
      card({ step: 1, title: 'Plano' },
        planBox,
        h('div', { class: 'row mt' },
          h('span', { class: 'muted small' }, 'Usar outro plano:'),
          fileButton('Importar CSV', '.csv,text/csv', async (text) => {
            try {
              const rows = parsePlanoCsv(text);
              await store.set('plano', { rows, savedAt: new Date().toISOString() });
              toast.success(`${rows.length} linhas importadas.`);
            } catch (err) {
              toast.error(err.message);
            }
          }, { cls: 'btn sm' }),
        ),
      ),
      card({ step: 2, title: 'Preencher' },
        checkbox('Salvar cada aula automaticamente', autoSave, (v) => { autoSave = v; }, 'Desmarque para só preencher os campos e salvar manualmente.'),
        h('p', { class: 'hint' }, 'Rodando pela extensão, o bloqueio do sistema com o DevTools aberto não acontece.'),
        runBtn, runner.el, result,
      ),
    );

    store.get('plano').then(v => { plano = v; render(); });
    ctx.onDestroy(store.watch('plano', v => { plano = v; render(); }));
  },
};
