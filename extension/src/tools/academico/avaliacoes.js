import { h, mount, toast, card, field, downloadText, fileButton } from '../../lib/dom.js';
import * as store from '../../lib/store.js';
import { toPlainCsv } from '../../lib/csv.js';
import { extractClasseIds, classeIdFromUrl } from '../../lib/moodle.js';
import { getActiveTab, detectSite, requireTab, runIsolated, createRunner } from '../../lib/tabs.js';
import { confirmInline } from '../../lib/ui.js';
import {
  ETAPA_LABELS, TIPO_LABELS, METODO_LABELS, AVALIACOES_HEADER,
  generateAvaliacoes, parseAvaliacoesCsv, inputToDate, dateToInput,
} from '../../lib/academico-logic.js';
import { addAvaliacoes } from '../../injected/academico.js';

const DEFAULT_HOST = 'https://academico.ifms.edu.br';
const avaliacoesUrl = (origin, id) => `${origin}/administrativo/professores/diario/${id}/avaliacoes`;

export default {
  id: 'avaliacoes',
  site: 'academico',
  icon: '📝',
  title: 'Avaliações',
  description: 'Gera o calendário de avaliações e cadastra em cada turma.',
  hint: 'Para cadastrar, abra …/diario/XXXXX/avaliacoes da turma.',
  isHere: (url) => /diario\/\d+\/avaliacoes/i.test(url),

  render(root, ctx) {
    let groups = [];
    let selectedId = '';
    let datas = {}; // classe_id -> { b1, b2 } (yyyy-mm-dd)
    let avaliacoes = [];
    let feitas = {}; // classe_id -> ISO date do cadastro

    const groupsBox = h('div');
    const datesBox = h('div');
    const listBox = h('div');
    const sendBox = h('div');
    const runner = createRunner();

    // ---------- Turmas ----------
    const nameInput = h('input', { type: 'text', placeholder: 'Ex.: DevWeb — 2026/1' });
    const links = h('textarea', { rows: 3, placeholder: `${DEFAULT_HOST}/administrativo/professores/diario/89655/avaliacoes\n89700` });

    async function addCurrentClasse() {
      const tab = await getActiveTab();
      const id = tab && detectSite(tab.url) === 'academico' ? classeIdFromUrl(tab.url) : '';
      if (!id) return toast.warning('Abra uma página do diário da turma (…/diario/XXXXX/…).');
      links.value = (links.value.trim() ? links.value.trim() + '\n' : '') + id;
    }

    async function saveGroup() {
      const name = nameInput.value.trim();
      const ids = extractClasseIds(links.value);
      if (!name) return toast.warning('Dê um nome para o grupo.');
      if (ids.length === 0) return toast.warning('Nenhum classe_id reconhecido.');
      const group = { id: Date.now().toString(), name, classes: ids, createdAt: new Date().toISOString() };
      groups = [...groups, group];
      await store.set('academicoGroups', groups);
      nameInput.value = '';
      links.value = '';
      selectGroup(group.id);
      toast.success(`Grupo "${name}" salvo com ${ids.length} turma(s).`);
    }

    function selectGroup(id) {
      selectedId = id;
      const g = groups.find(x => x.id === id);
      datas = {};
      g?.classes.forEach(cid => { datas[cid] = { b1: '', b2: '' }; });
      renderGroups();
      renderDates();
    }

    function renderGroups() {
      mount(groupsBox,
        groups.length
          ? h('div', { class: 'chips' }, groups.map(g => h('button', {
            class: `chip ${g.id === selectedId ? 'on' : ''}`,
            onclick: () => selectGroup(g.id),
          }, `${g.name} (${g.classes.length})`)))
          : h('p', { class: 'hint' }, 'Nenhum grupo salvo. Crie um abaixo.'),
      );
    }

    // ---------- Datas ----------
    function renderDates() {
      const g = groups.find(x => x.id === selectedId);
      if (!g) { mount(datesBox); return; }
      const delBtn = h('button', { class: 'btn sm danger' }, 'Excluir grupo');
      delBtn.addEventListener('click', async () => {
        if (!(await confirmInline(delBtn, `Excluir o grupo "${g.name}"?`, 'Excluir'))) return;
        groups = groups.filter(x => x.id !== g.id);
        await store.set('academicoGroups', groups);
        selectGroup('');
      });
      mount(datesBox, card({ step: 2, title: `Datas das provas — ${g.name}` },
        h('table', null,
          h('thead', null, h('tr', null, h('th', null, 'Turma'), h('th', null, 'Prova B1'), h('th', null, 'Prova B2'))),
          h('tbody', null, g.classes.map(cid => h('tr', null,
            h('td', null, h('span', { class: 'chip' }, cid)),
            h('td', null, h('input', { type: 'date', value: datas[cid]?.b1 || '', oninput: (e) => { datas[cid].b1 = e.target.value; } })),
            h('td', null, h('input', { type: 'date', value: datas[cid]?.b2 || '', oninput: (e) => { datas[cid].b2 = e.target.value; } })),
          ))),
        ),
        h('div', { class: 'row mt' },
          h('button', { class: 'btn primary grow', onclick: () => gerar(g) }, 'Gerar avaliações'),
          delBtn,
        ),
        h('p', { class: 'hint' }, 'Padrão: Atividades EAD (B−7d), Prova, AT (B+7d), Recuperação (B+14d) e Ponto Extra no 2º bimestre.'),
      ));
    }

    async function gerar(g) {
      const novas = [];
      for (const cid of g.classes) {
        const d = datas[cid];
        if (!d?.b1 || !d?.b2) return toast.warning(`Preencha as datas da Prova B1 e B2 da turma ${cid}.`);
        novas.push(...generateAvaliacoes(cid, inputToDate(d.b1), inputToDate(d.b2)));
      }
      // Substitui só as turmas deste grupo; mantém as demais.
      avaliacoes = [...avaliacoes.filter(a => !g.classes.includes(String(a.classe_id))), ...novas];
      g.classes.forEach(cid => { delete feitas[cid]; });
      await Promise.all([store.set('avaliacoes', avaliacoes), store.set('avaliacoesFeitas', feitas)]);
      renderList();
      renderSend();
      toast.success(`${novas.length} avaliações geradas.`);
    }

    // ---------- Lista editável ----------
    let saveTimer = null;
    function persist() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => store.set('avaliacoes', avaliacoes), 300);
    }
    function edit(av, key, value) {
      av[key] = value;
      persist();
    }
    const opts = (labels, current) => Object.entries(labels).map(([v, l]) => h('option', { value: v, selected: v === current }, l));

    function renderList() {
      if (avaliacoes.length === 0) {
        mount(listBox, card({ step: 3, title: 'Avaliações' },
          h('div', { class: 'empty' }, 'Nenhuma avaliação gerada.'),
          h('div', { class: 'row' }, importBtn()),
        ));
        return;
      }
      const porTurma = {};
      avaliacoes.forEach(av => { (porTurma[av.classe_id] ||= []).push(av); });

      const clearBtn = h('button', { class: 'btn sm danger' }, 'Limpar');
      clearBtn.addEventListener('click', async () => {
        if (!(await confirmInline(clearBtn, 'Apagar todas as avaliações geradas?', 'Apagar'))) return;
        avaliacoes = [];
        feitas = {};
        await Promise.all([store.set('avaliacoes', []), store.set('avaliacoesFeitas', {})]);
        renderList();
        renderSend();
      });

      mount(listBox, card({ step: 3, title: `Avaliações (${avaliacoes.length})` },
        h('div', { class: 'row' },
          h('button', {
            class: 'btn sm',
            onclick: () => downloadText(`avaliacoes_${new Date().toISOString().slice(0, 10)}.csv`,
              toPlainCsv(AVALIACOES_HEADER, avaliacoes.map(a => AVALIACOES_HEADER.map(k => a[k]))), { bom: false }),
          }, 'Exportar CSV'),
          importBtn(),
          clearBtn,
        ),
        Object.entries(porTurma).map(([cid, avs]) => h('div', { class: 'mt' },
          h('div', { class: 'small', style: { fontWeight: 700, margin: '6px 0 4px' } }, `Turma ${cid}`, feitas[cid] ? ' ✓ cadastrada' : ''),
          h('div', { class: 'table-wrap' }, h('table', { style: { minWidth: '640px' } },
            h('thead', null, h('tr', null, ['Data', 'Descrição', 'Etapa', 'Tipo', 'Peso', 'Cálculo', 'Valor', ''].map(t => h('th', null, t)))),
            h('tbody', null, avs.map(av => h('tr', null,
              h('td', null, h('input', { type: 'date', value: dateToInput(av.data_avaliacao), onchange: (e) => edit(av, 'data_avaliacao', inputToDate(e.target.value)) })),
              h('td', null, h('input', { type: 'text', value: av.descricao, oninput: (e) => edit(av, 'descricao', e.target.value) })),
              h('td', null, h('select', { onchange: (e) => edit(av, 'etapa_avaliacao_id', e.target.value) }, opts(ETAPA_LABELS, av.etapa_avaliacao_id))),
              h('td', null, h('select', { onchange: (e) => edit(av, 'tipo_avaliacao_id', e.target.value) }, opts(TIPO_LABELS, av.tipo_avaliacao_id))),
              h('td', null, h('input', { type: 'number', step: '0.1', min: '0', max: '10', style: { width: '56px' }, value: av.peso, oninput: (e) => edit(av, 'peso', e.target.value) })),
              h('td', null, h('select', { onchange: (e) => edit(av, 'metodo_calculo', e.target.value) }, opts(METODO_LABELS, av.metodo_calculo))),
              h('td', null, h('input', { type: 'number', step: '0.1', min: '0', max: '10', style: { width: '56px' }, value: av.valor, oninput: (e) => edit(av, 'valor', e.target.value) })),
              h('td', null, h('button', {
                class: 'btn sm', title: 'Remover',
                onclick: () => {
                  avaliacoes = avaliacoes.filter(x => x !== av);
                  persist();
                  renderList();
                  renderSend();
                },
              }, '✕')),
            ))),
          )),
        )),
      ));
    }

    function importBtn() {
      return fileButton('Importar CSV', '.csv,text/csv', async (text) => {
        try {
          avaliacoes = parseAvaliacoesCsv(text);
          feitas = {};
          await Promise.all([store.set('avaliacoes', avaliacoes), store.set('avaliacoesFeitas', {})]);
          renderList();
          renderSend();
          toast.success(`${avaliacoes.length} avaliações importadas.`);
        } catch (err) {
          toast.error(err.message);
        }
      }, { cls: 'btn sm' });
    }

    // ---------- Cadastro ----------
    async function renderSend() {
      const tab = await getActiveTab();
      const onAcademico = tab && detectSite(tab.url) === 'academico';
      const origin = onAcademico ? new URL(tab.url).origin : DEFAULT_HOST;
      const current = onAcademico && /avaliacoes/i.test(tab.url) ? classeIdFromUrl(tab.url) : '';
      const turmas = [...new Set(avaliacoes.map(a => String(a.classe_id)))];
      const doTurma = current ? avaliacoes.filter(a => String(a.classe_id) === current) : [];

      const sendBtn = h('button', {
        class: 'btn primary block',
        disabled: doTurma.length === 0,
        onclick: () => cadastrar(sendBtn),
      }, doTurma.length ? `Cadastrar ${doTurma.length} avaliações na turma ${current}` : 'Cadastrar na turma aberta');

      mount(sendBox, card({ step: 4, title: 'Cadastrar no sistema' },
        current
          ? h('div', { class: `banner ${doTurma.length ? 'ok' : 'warn'}` },
            doTurma.length ? `Turma aberta: ${current}${feitas[current] ? ' (já cadastrada antes!)' : ''}` : `A turma aberta (${current}) não tem avaliações geradas.`)
          : h('div', { class: 'banner' }, 'Abra a página de avaliações de uma turma para cadastrar.'),
        sendBtn,
        runner.el,
        turmas.length > 0 ? h('div', { class: 'mt' },
          h('div', { class: 'small muted', style: { marginBottom: '4px' } }, 'Ir para a turma:'),
          h('div', { class: 'chips' }, turmas.map(cid => h('button', {
            class: `chip ${cid === current ? 'on' : ''}`,
            title: 'Abrir a página de avaliações desta turma nesta aba',
            onclick: async () => {
              const t = await getActiveTab();
              if (t) await chrome.tabs.update(t.id, { url: avaliacoesUrl(origin, cid) });
            },
          }, `${feitas[cid] ? '✓ ' : ''}${cid}`))),
        ) : null,
      ));
    }

    async function cadastrar(btn) {
      const tab = await requireTab('academico');
      if (!tab) return;
      const cid = classeIdFromUrl(tab.url);
      const n = avaliacoes.filter(a => String(a.classe_id) === cid).length;
      const aviso = feitas[cid] ? '\nAtenção: esta turma já foi cadastrada por aqui; repetir duplica as avaliações.' : '';
      if (!(await confirmInline(btn, `Cadastrar ${n} avaliações na turma ${cid}?${aviso}`, 'Cadastrar'))) return;
      const res = await runner.run(tab, (runId) => runIsolated(tab.id, addAvaliacoes, [runId, avaliacoes]), { label: 'Cadastrando avaliações…' });
      if (!res) return;
      if (res.ok > 0) {
        feitas[res.classeId] = new Date().toISOString();
        await store.set('avaliacoesFeitas', feitas);
      }
      runner.line(`${res.ok} de ${res.total} avaliações cadastradas.` + (res.erros.length ? ` Erros: ${res.erros.join(' | ')}` : ''), res.erros.length ? 'warn' : 'ok');
      if (res.ok > 0) {
        await chrome.tabs.reload(tab.id);
        runner.line('Página recarregada para mostrar as avaliações.', 'ok');
      }
      renderList();
    }

    // ---------- Montagem ----------
    mount(root,
      card({ step: 1, title: 'Turmas' },
        groupsBox,
        h('details', { class: 'mt' },
          h('summary', { class: 'small', style: { cursor: 'pointer', fontWeight: 600 } }, 'Novo grupo de turmas'),
          h('div', { class: 'mt' },
            field('Nome do grupo', nameInput),
            field('Links do diário ou classe_ids (um por linha)', links),
            h('div', { class: 'row' },
              h('button', { class: 'btn', onclick: addCurrentClasse }, '+ Turma atual'),
              h('button', { class: 'btn primary grow', onclick: saveGroup }, 'Salvar grupo'),
            ),
          ),
        ),
      ),
      datesBox,
      listBox,
      sendBox,
    );

    Promise.all([
      store.get('academicoGroups', []),
      store.get('avaliacoes', []),
      store.get('avaliacoesFeitas', {}),
    ]).then(([g, a, f]) => {
      groups = g;
      avaliacoes = a;
      feitas = f;
      renderGroups();
      renderList();
      renderSend();
    });

    // Atualiza a turma detectada quando a aba muda.
    ctx.onTabChange(() => { if (!runner.running) renderSend(); });
  },
};
