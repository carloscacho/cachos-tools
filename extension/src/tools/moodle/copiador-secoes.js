import { h, mount, toast, card, checkbox } from '../../lib/dom.js';
import { requireTab, runIsolated, runMain, createRunner } from '../../lib/tabs.js';
import { courseTargets, sectionPicker } from '../../lib/components.js';
import { confirmInline, resultBanner } from '../../lib/ui.js';
import { copySection, getPageSesskey } from '../../injected/moodle.js';

export default {
  id: 'copiador-secoes',
  site: 'moodle',
  icon: '🗂️',
  title: 'Copiador de Seções',
  description: 'Replica uma seção inteira (nome, descrição e recursos) para vários cursos.',
  hint: 'Abra a página inicial do curso de ORIGEM, de preferência com o "Modo de edição" ativo.',
  isHere: (url) => /\/course\/view\.php/.test(url),

  render(root, ctx) {
    let sameNumber = true;
    let copyName = true;
    let copyModules = true;

    const source = sectionPicker({ label: 'Seção a copiar', initial: 1 });
    const target = sectionPicker({ label: 'Seção de destino', initial: 1 });
    const targets = courseTargets();
    [source, target, targets].forEach(c => ctx.onDestroy(c.destroy));

    const targetBox = h('div', { hidden: true }, target.el);
    const runner = createRunner();
    const result = h('div');
    const runBtn = h('button', { class: 'btn primary block', onclick: run }, 'Copiar seção');

    async function run() {
      if (!copyName && !copyModules) return toast.warning('Escolha copiar o nome e/ou os recursos.');
      const ids = targets.getIds();
      if (ids.length === 0) return toast.warning('Informe ao menos um curso de destino.');
      const tab = await requireTab('moodle');
      if (!tab) return;

      const cfg = {
        courseIds: ids,
        sourceSection: source.value,
        targetSection: sameNumber ? source.value : target.value,
        copyName,
        copyModules,
      };
      const ok = await confirmInline(runBtn,
        `Copiar a seção ${cfg.sourceSection} do curso aberto para a seção ${cfg.targetSection} de ${ids.length} curso(s)?\n(O curso de origem é ignorado se estiver na lista.)`,
        'Copiar');
      if (!ok) return;

      let sesskey = '';
      try { sesskey = await runMain(tab.id, getPageSesskey); } catch { /* usa o fallback do DOM */ }

      mount(result);
      const res = await runner.run(tab, (runId) => runIsolated(tab.id, copySection, [runId, cfg, sesskey]), { label: 'Copiando seção…' });
      if (res) mount(result, resultBanner(res));
    }

    mount(root,
      card({ step: 1, title: 'Origem' },
        h('p', { class: 'hint' }, 'Abra o curso de origem nesta aba. Com o "Modo de edição" ativo, o nome e a descrição da seção também são copiados.'),
        source.el,
        checkbox('Usar a mesma seção nos cursos de destino', sameNumber, (v) => { sameNumber = v; targetBox.hidden = v; }),
        targetBox,
      ),
      card({ step: 2, title: 'O que copiar' },
        checkbox('Nome e descrição da seção', copyName, (v) => { copyName = v; }, 'Precisa do "Modo de edição" ativo.'),
        checkbox('Recursos e atividades', copyModules, (v) => { copyModules = v; }, 'Cada item é recriado no destino. Arquivos anexados não são copiados.'),
      ),
      card({ step: 3, title: 'Destino' }, targets.el),
      card({ step: 4, title: 'Executar' },
        h('p', { class: 'hint' }, 'Se a seção de destino não existir, ela é criada no fim do curso.'),
        runBtn, runner.el, result,
      ),
    );
  },
};
