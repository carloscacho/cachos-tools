import { h, mount, toast, card, field, fileButton } from '../../lib/dom.js';
import * as store from '../../lib/store.js';
import { classeIdFromUrl } from '../../lib/moodle.js';
import { requireTab, getActiveTab, runIsolated, runMain } from '../../lib/tabs.js';
import { confirmInline } from '../../lib/ui.js';
import {
  TECNICA_LABELS, RECURSO_LABELS,
  combinarProposta, parsePlanoCsv, parseAvaliacoesCsv,
} from '../../lib/academico-logic.js';
import { readTabelaLote, fillProposta } from '../../injected/academico.js';

export default {
  id: 'preenchedor-proposta',
  site: 'academico',
  icon: '🧩',
  title: 'Preenchedor de Proposta',
  description: 'Monta a Proposta de Trabalho com o plano antigo e as avaliações.',
  hint: 'Abra a página da Proposta de Trabalho (tabela de semanas).',
  isHere: (url) => /proposta/i.test(url),

  render(root, ctx) {
    let plano = null;
    let avaliacoes = [];
    let semanas = [];
    let propostas = [];
    let classeId = '';

    const sourcesBox = h('div');
    const weeksBox = h('div');
    const listBox = h('div');
    const result = h('div');

    // ---------- 1. Dados ----------
    function renderSources() {
      const turmas = [...new Set(avaliacoes.map(a => String(a.classe_id)))];
      if (classeId && !turmas.includes(classeId)) classeId = '';
      if (!classeId && turmas.length) classeId = turmas[0];

      const planoOk = plano?.rows?.length > 0;
      mount(sourcesBox,
        h('div', { class: `banner ${planoOk ? 'ok' : 'warn'}` },
          planoOk ? `Plano: ${plano.rows.length} linhas.` : 'Sem plano salvo (use o Coletor de Plano ou importe o CSV).'),
        h('div', { class: `banner ${avaliacoes.length ? 'ok' : 'warn'}` },
          avaliacoes.length ? `Avaliações: ${avaliacoes.length} de ${turmas.length} turma(s).` : 'Sem avaliações (gere na ferramenta Avaliações ou importe o CSV). Opcional.'),
        turmas.length ? field('Turma (para posicionar as provas)',
          h('select', { onchange: (e) => { classeId = e.target.value; } },
            turmas.map(t => h('option', { value: t, selected: t === classeId }, t)))) : null,
        h('div', { class: 'row' },
          fileButton('Importar plano (CSV)', '.csv,text/csv', async (text) => {
            try {
              const rows = parsePlanoCsv(text);
              await store.set('plano', { rows, savedAt: new Date().toISOString() });
              toast.success(`${rows.length} linhas do plano importadas.`);
            } catch (err) { toast.error(err.message); }
          }, { cls: 'btn sm' }),
          fileButton('Importar avaliações (CSV)', '.csv,text/csv', async (text) => {
            try {
              const rows = parseAvaliacoesCsv(text);
              await store.set('avaliacoes', rows);
              toast.success(`${rows.length} avaliações importadas.`);
            } catch (err) { toast.error(err.message); }
          }, { cls: 'btn sm' }),
        ),
      );
    }

    // ---------- 2. Semanas ----------
    async function readWeeks() {
      const tab = await requireTab('academico');
      if (!tab) return;
      try {
        const res = await runIsolated(tab.id, readTabelaLote);
        semanas = res.semanas;
        const fromUrl = classeIdFromUrl(tab.url);
        if (fromUrl && avaliacoes.some(a => String(a.classe_id) === fromUrl)) {
          classeId = fromUrl;
          renderSources();
        }
        renderWeeks();
        toast.success(`${semanas.length} semanas lidas.`);
      } catch (err) {
        toast.error(err.message);
      }
    }

    function renderWeeks() {
      mount(weeksBox,
        semanas.length
          ? h('div', { class: 'banner ok' }, `${semanas.length} semanas · ${semanas.reduce((s, w) => s + w.numAulas, 0)} aulas.`)
          : h('p', { class: 'hint' }, 'Com a página da Proposta aberta, leia as semanas da tabela.'),
        h('button', { class: 'btn block', onclick: readWeeks }, semanas.length ? 'Ler semanas de novo' : 'Ler semanas desta página'),
        h('button', { class: 'btn primary block mt', disabled: !semanas.length, onclick: combinar }, 'Combinar plano + avaliações'),
      );
    }

    function combinar() {
      if (!plano?.rows?.length) return toast.warning('Importe o plano de ensino primeiro.');
      if (!semanas.length) return toast.warning('Leia as semanas da página primeiro.');
      const doTurma = classeId ? avaliacoes.filter(a => String(a.classe_id) === classeId) : avaliacoes;
      propostas = combinarProposta(plano.rows, doTurma, semanas);
      renderList();
      toast.success(`${propostas.length} semanas montadas.`);
    }

    // ---------- 3. Revisão ----------
    function idPicker(selected, labels, onChange) {
      const box = h('div', { class: 'chips' });
      const render = () => {
        const add = h('select', {
          style: { width: 'auto', padding: '1px 4px', fontSize: '11px' },
          onchange: (e) => { if (e.target.value) { selected.push(e.target.value); onChange(); render(); } },
        },
        h('option', { value: '' }, '+'),
        Object.entries(labels).filter(([id]) => !selected.includes(id)).map(([id, l]) => h('option', { value: id }, l)));
        mount(box,
          selected.map(id => h('button', {
            class: 'chip on', title: 'Remover',
            onclick: () => { selected.splice(selected.indexOf(id), 1); onChange(); render(); },
          }, `${labels[id] || id} ✕`)),
          add,
        );
      };
      render();
      return box;
    }

    function renderList() {
      if (!propostas.length) { mount(listBox); return; }
      mount(listBox, card({ step: 3, title: `Revisar (${propostas.length} semanas)` },
        h('p', { class: 'hint' }, 'Ajuste o conteúdo, as técnicas e os recursos de cada semana antes de preencher.'),
        propostas.map((p, i) => h('div', { style: { borderTop: i ? '1px solid var(--border)' : '0', padding: '8px 0' } },
          h('div', { class: 'small', style: { fontWeight: 700, marginBottom: '4px' } },
            `${i + 1}. ${p.mes} · ${p.inicio}–${p.fim} · ${p.numAulas} aula(s)`),
          h('textarea', { rows: 2, value: p.conteudos.join(', '), oninput: (e) => { p.conteudos = [e.target.value]; } }),
          h('div', { class: 'small muted', style: { margin: '4px 0 2px' } }, 'Técnicas'),
          idPicker(p.tecnicas, TECNICA_LABELS, () => {}),
          h('div', { class: 'small muted', style: { margin: '4px 0 2px' } }, 'Recursos'),
          idPicker(p.recursos, RECURSO_LABELS, () => {}),
        )),
      ),
      card({ step: 4, title: 'Preencher' },
        h('p', { class: 'hint' }, 'Os campos da tabela são preenchidos; confira e salve no sistema.'),
        h('button', { class: 'btn primary block', onclick: (e) => preencher(e.currentTarget) }, 'Preencher na página'),
        result,
      ));
    }

    async function preencher(btn) {
      const tab = await requireTab('academico');
      if (!tab) return;
      const vazias = propostas.filter(p => !p.conteudos.join('').trim()).length;
      const ok = await confirmInline(btn,
        `Preencher ${propostas.length} semanas da Proposta de Trabalho aberta?` + (vazias ? `\n${vazias} semana(s) estão sem conteúdo.` : ''),
        'Preencher');
      if (!ok) return;
      try {
        const payload = propostas.map(p => ({
          conteudos: p.conteudos.map(c => c.trim()).filter(Boolean),
          tecnicas: p.tecnicas,
          recursos: p.recursos,
        }));
        const res = await runMain(tab.id, fillProposta, [payload]);
        mount(result, h('div', { class: `banner ${res.falhas || res.semLinha ? 'warn' : 'ok'} mt` },
          `✅ ${res.sucessos} linhas preenchidas` +
          (res.falhas ? ` · ❌ ${res.falhas} falha(s)` : '') +
          (res.semLinha ? ` · ${res.semLinha} semana(s) sem linha correspondente na tabela` : '') +
          '. Confira e salve.'));
        toast.success(`${res.sucessos} linhas preenchidas.`);
      } catch (err) {
        mount(result, h('div', { class: 'banner err mt' }, err.message));
      }
    }

    mount(root,
      card({ step: 1, title: 'Dados' }, sourcesBox),
      card({ step: 2, title: 'Semanas da tabela nova' }, weeksBox),
      listBox,
    );
    renderWeeks();

    Promise.all([store.get('plano'), store.get('avaliacoes', []), getActiveTab()]).then(([p, a, tab]) => {
      plano = p;
      avaliacoes = a;
      const fromUrl = tab ? classeIdFromUrl(tab.url) : '';
      if (fromUrl) classeId = fromUrl;
      renderSources();
    });
    ctx.onDestroy(store.watch('plano', v => { plano = v; renderSources(); }));
    ctx.onDestroy(store.watch('avaliacoes', v => { avaliacoes = v || []; renderSources(); }));
  },
};
