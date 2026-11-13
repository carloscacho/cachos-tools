import { h, mount, toast, card, downloadText, fileButton } from '../../lib/dom.js';
import * as store from '../../lib/store.js';
import { toPlainCsv } from '../../lib/csv.js';
import { requireTab, runIsolated } from '../../lib/tabs.js';
import { confirmInline } from '../../lib/ui.js';
import { PLANO_HEADER, parsePlanoCsv, planoToRows } from '../../lib/academico-logic.js';
import { readPlano } from '../../injected/academico.js';

export default {
  id: 'coletor-plano',
  site: 'academico',
  icon: '📄',
  title: 'Coletor de Plano',
  description: 'Lê o Plano de Ensino da página e salva para o Diário e a Proposta.',
  hint: 'Abra o Plano de Ensino com a tabela "DETALHAMENTO DA PROPOSTA DE TRABALHO".',
  isHere: () => false,

  render(root, ctx) {
    const readBtn = h('button', { class: 'btn primary block', onclick: read }, 'Ler plano desta página');
    const dataBox = h('div');

    async function read() {
      const tab = await requireTab('academico');
      if (!tab) return;
      readBtn.disabled = true;
      try {
        const res = await runIsolated(tab.id, readPlano);
        await store.set('plano', res);
        toast.success(`${res.rows.length} linhas do plano salvas.`);
      } catch (err) {
        toast.error(err.message);
      } finally {
        readBtn.disabled = false;
      }
    }

    function render(plano) {
      if (!plano?.rows?.length) {
        mount(dataBox, card(null, h('div', { class: 'empty' }, 'Nenhum plano salvo ainda.')));
        return;
      }
      const clearBtn = h('button', { class: 'btn sm danger' }, 'Limpar');
      clearBtn.addEventListener('click', async () => {
        if (await confirmInline(clearBtn, 'Apagar o plano salvo?', 'Apagar')) await store.remove('plano');
      });
      const totalAulas = plano.rows.reduce((s, r) => s + (r.numAulas || 0), 0);
      mount(dataBox, card({ step: 2, title: 'Plano salvo' },
        h('p', { class: 'hint' }, `${plano.rows.length} linhas · ${totalAulas} aulas`,
          plano.savedAt ? ` · ${new Date(plano.savedAt).toLocaleString('pt-BR')}` : ''),
        h('div', { class: 'row' },
          h('button', {
            class: 'btn sm',
            onclick: () => downloadText('plano_ensino.csv', toPlainCsv(PLANO_HEADER, planoToRows(plano.rows))),
          }, 'Baixar CSV'),
          clearBtn,
        ),
        h('div', { class: 'table-wrap mt' }, h('table', null,
          h('thead', null, h('tr', null, h('th', null, 'Mês'), h('th', null, 'Aulas'), h('th', null, 'Conteúdo'), h('th', null, 'Metodologia'))),
          h('tbody', null, plano.rows.map(r => h('tr', null,
            h('td', null, r.mes), h('td', null, r.numAulas), h('td', null, r.conteudo), h('td', { class: 'muted' }, r.metodologia)))),
        )),
        h('p', { class: 'hint mt' }, 'O Preenchedor de Diário e o Preenchedor de Proposta já usam este plano.'),
      ));
    }

    mount(root,
      card({ step: 1, title: 'Ler o plano' },
        h('p', { class: 'hint' }, 'Na página do Plano de Ensino, clique abaixo. Não precisa mais copiar o HTML.'),
        readBtn,
        h('div', { class: 'row mt' },
          h('span', { class: 'muted small' }, 'Já tem o CSV?'),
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
      dataBox,
    );

    store.get('plano').then(render);
    ctx.onDestroy(store.watch('plano', render));
  },
};
