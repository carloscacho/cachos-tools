import { h, mount, toast, card, field } from '../../lib/dom.js';
import * as store from '../../lib/store.js';
import { extractCourseIds, courseIdFromUrl } from '../../lib/moodle.js';
import { getActiveTab, detectSite } from '../../lib/tabs.js';
import { confirmInline } from '../../lib/ui.js';

export default {
  id: 'grupos-cursos',
  site: 'moodle',
  icon: '🔗',
  title: 'Grupos de Cursos',
  description: 'Salve conjuntos de turmas para usar como destino nas cópias.',
  hint: null,
  isHere: () => false,

  render(root, ctx) {
    const nameInput = h('input', { type: 'text', placeholder: 'Ex.: DevWeb — 2026/1' });
    const links = h('textarea', { rows: 5, placeholder: 'https://presencial.ifms.edu.br/course/view.php?id=5560\n5561\n5562' });
    const list = h('div');

    async function addCurrent() {
      const tab = await getActiveTab();
      const id = tab && detectSite(tab.url) === 'moodle' ? courseIdFromUrl(tab.url) : '';
      if (!id) return toast.warning('Abra a página de um curso do Moodle nesta aba.');
      links.value = (links.value.trim() ? links.value.trim() + '\n' : '') + id;
    }

    async function save() {
      const name = nameInput.value.trim();
      const ids = extractCourseIds(links.value);
      if (!name) return toast.warning('Dê um nome para o grupo.');
      if (ids.length === 0) return toast.warning('Nenhum ID de curso reconhecido.');
      const groups = await store.get('courseGroups', []);
      groups.push({ id: Date.now().toString(), name, courses: ids, createdAt: new Date().toISOString() });
      await store.set('courseGroups', groups);
      nameInput.value = '';
      links.value = '';
      toast.success(`Grupo "${name}" salvo com ${ids.length} curso(s).`);
    }

    function renderList(groups) {
      if (!groups?.length) {
        mount(list, h('div', { class: 'empty' }, 'Nenhum grupo salvo.'));
        return;
      }
      mount(list, groups.map(g => {
        const del = h('button', { class: 'btn sm danger', title: 'Excluir' }, 'Excluir');
        del.addEventListener('click', async () => {
          if (!(await confirmInline(del, `Excluir o grupo "${g.name}"?`, 'Excluir'))) return;
          const all = await store.get('courseGroups', []);
          await store.set('courseGroups', all.filter(x => x.id !== g.id));
        });
        return h('div', { class: 'card' },
          h('div', { class: 'row' },
            h('strong', { class: 'grow' }, g.name),
            h('button', {
              class: 'btn sm',
              title: 'Usar como cursos de destino nas ferramentas',
              onclick: async () => {
                await store.set('targetCourses', g.courses.join('\n'));
                toast.success(`"${g.name}" definido como destino.`);
              },
            }, 'Usar como destino'),
            del,
          ),
          h('div', { class: 'chips mt' }, g.courses.map(id => h('span', { class: 'chip' }, id))),
        );
      }));
    }

    mount(root,
      card('Novo grupo',
        field('Nome do grupo', nameInput),
        field('Links ou IDs dos cursos (um por linha)', links),
        h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: addCurrent }, '+ Curso atual'),
          h('button', { class: 'btn primary grow', onclick: save }, 'Salvar grupo'),
        ),
      ),
      h('h3', { style: { margin: '14px 2px 8px', fontSize: '13px' } }, 'Grupos salvos'),
      list,
    );

    store.get('courseGroups', []).then(renderList);
    ctx.onDestroy(store.watch('courseGroups', renderList));
  },
};
