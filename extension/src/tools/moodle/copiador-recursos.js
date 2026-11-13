import { h, mount, toast, card } from '../../lib/dom.js';
import { requireTab, runIsolated, createRunner } from '../../lib/tabs.js';
import { courseTargets, sectionPicker } from '../../lib/components.js';
import { confirmInline, resultBanner } from '../../lib/ui.js';
import { copyResource } from '../../injected/moodle.js';

export default {
  id: 'copiador-recursos',
  site: 'moodle',
  icon: '📋',
  title: 'Copiador de Recursos',
  description: 'Replica um recurso/atividade aberto para vários cursos.',
  hint: 'Abra o recurso → "Editar configurações" (course/modedit.php?update=…).',
  isHere: (url) => /\/course\/modedit\.php/.test(url) && /[?&]update=/.test(url),

  render(root, ctx) {
    const targets = courseTargets();
    const section = sectionPicker({ label: 'Seção de destino' });
    ctx.onDestroy(targets.destroy);
    ctx.onDestroy(section.destroy);
    const runner = createRunner();
    const result = h('div');
    const runBtn = h('button', { class: 'btn primary block', onclick: run }, 'Copiar para os cursos');

    async function run() {
      const ids = targets.getIds();
      if (ids.length === 0) return toast.warning('Informe ao menos um curso de destino.');
      const tab = await requireTab('moodle');
      if (!tab) return;
      if (!(await confirmInline(runBtn, `Copiar o recurso aberto para a seção ${section.value} de ${ids.length} curso(s)?`, 'Copiar'))) return;
      mount(result);
      const res = await runner.run(tab, (runId) => runIsolated(tab.id, copyResource, [runId, ids, section.value]), { label: 'Copiando recurso…' });
      if (res) mount(result, resultBanner({ ...res, total: ids.length }));
    }

    mount(root,
      card({ step: 1, title: 'Origem' },
        h('p', { class: 'hint' }, 'Abra a página de edição do recurso que será copiado (qualquer tipo: página, URL, tarefa, arquivo…). Arquivos anexados não são copiados.'),
      ),
      card({ step: 2, title: 'Destino' }, targets.el, h('div', { class: 'mt' }, section.el)),
      card({ step: 3, title: 'Executar' }, runBtn, runner.el, result),
    );
  },
};
