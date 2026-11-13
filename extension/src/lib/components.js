import { h, mount, toast, field } from './dom.js';
import * as store from './store.js';
import { extractCourseIds, courseIdFromUrl } from './moodle.js';
import { getActiveTab, detectSite, runIsolated } from './tabs.js';
import { collectSections } from '../injected/moodle.js';

/**
 * Cursos de destino do Moodle (compartilhado entre as ferramentas).
 * Retorna { el, getIds() }.
 */
export function courseTargets({ label = 'Cursos de destino (URLs ou IDs, um por linha)' } = {}) {
  const textarea = h('textarea', {
    rows: 4,
    placeholder: 'https://presencial.ifms.edu.br/course/view.php?id=5560\n5561\n5562',
  });
  const groupSelect = h('select', { class: 'grow', hidden: true });
  const chips = h('div', { class: 'chips mt' });

  const refreshChips = () => {
    const ids = extractCourseIds(textarea.value);
    mount(chips, ids.length
      ? ids.map(id => h('span', { class: 'chip' }, id))
      : h('span', { class: 'muted small' }, 'Nenhum curso reconhecido.'));
  };

  let saveTimer = null;
  textarea.addEventListener('input', () => {
    refreshChips();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.set('targetCourses', textarea.value), 300);
  });

  const renderGroups = (groups) => {
    groupSelect.hidden = !groups?.length;
    mount(groupSelect,
      h('option', { value: '' }, 'Carregar grupo salvo…'),
      (groups || []).map(g => h('option', { value: g.id }, `${g.name} (${g.courses.length})`)),
    );
  };
  groupSelect.addEventListener('change', async () => {
    const groups = await store.get('courseGroups', []);
    const g = groups.find(x => x.id === groupSelect.value);
    groupSelect.value = '';
    if (!g) return;
    textarea.value = g.courses.join('\n');
    await store.set('targetCourses', textarea.value);
    refreshChips();
    toast.success(`Grupo "${g.name}" carregado.`);
  });

  const addCurrent = h('button', {
    class: 'btn sm', type: 'button', title: 'Adiciona o curso aberto na aba atual',
    onclick: async () => {
      const tab = await getActiveTab();
      const id = tab && detectSite(tab.url) === 'moodle' ? courseIdFromUrl(tab.url) : '';
      if (!id) return toast.warning('Abra a página de um curso do Moodle nesta aba.');
      const ids = extractCourseIds(textarea.value);
      if (ids.includes(id)) return toast('Esse curso já está na lista.');
      textarea.value = (textarea.value.trim() ? textarea.value.trim() + '\n' : '') + id;
      await store.set('targetCourses', textarea.value);
      refreshChips();
    },
  }, '+ Curso atual');

  store.get('targetCourses', '').then(v => { textarea.value = v; refreshChips(); });
  store.get('courseGroups', []).then(renderGroups);
  const stopWatch = store.watch('courseGroups', renderGroups);

  const el = h('div', null,
    h('label', { class: 'field' },
      h('span', null, label),
      textarea,
    ),
    h('div', { class: 'row' }, groupSelect, addCurrent),
    chips,
  );
  return { el, getIds: () => extractCourseIds(textarea.value), destroy: stopWatch };
}

/**
 * Seletor de seção pelo nome. As seções são lidas da aba atual (página do curso)
 * e ficam salvas para todas as ferramentas. Sem seções salvas, vira um campo numérico.
 * Retorna { el, get value() }.
 */
export function sectionPicker({ label = 'Seção de destino', initial = 0, onChange } = {}) {
  let value = initial;
  let data = null;
  const control = h('div');
  const info = h('div', { class: 'small muted' });

  const set = (v) => {
    value = Number.isFinite(v) ? v : 0;
    onChange?.(value);
  };

  const render = () => {
    const sections = data?.sections || [];
    if (sections.length) {
      const select = h('select', { onchange: (e) => set(parseInt(e.target.value, 10)) },
        sections.some(s => s.number === value) ? null : h('option', { value }, `Seção ${value}`),
        sections.map(s => h('option', { value: s.number, selected: s.number === value }, `${s.number} — ${s.name}`)),
      );
      mount(control, select);
      mount(info, `Seções de "${data.courseName || 'curso ' + data.courseId}". `);
    } else {
      mount(control, h('input', { type: 'number', min: 0, value, oninput: (e) => set(parseInt(e.target.value, 10) || 0) }));
      mount(info, 'Abra a página de um curso e clique em "Ler seções" para escolher pelo nome.');
    }
  };

  const readBtn = h('button', {
    class: 'link-btn', type: 'button',
    onclick: async () => {
      const tab = await getActiveTab();
      if (!tab || detectSite(tab.url) !== 'moodle') return toast.warning('Abra a página inicial de um curso do Moodle nesta aba.');
      try {
        const payload = await runIsolated(tab.id, collectSections);
        await store.set('sections', payload);
        toast.success(`${payload.sections.length} seções lidas${payload.courseName ? ` de "${payload.courseName}"` : ''}.`);
      } catch (err) {
        toast.error(err.message);
      }
    },
  }, '↻ Ler seções da aba');

  store.get('sections').then(v => { data = v; render(); });
  const stopWatch = store.watch('sections', v => { data = v; render(); });

  const el = h('div', { class: 'field' },
    h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '4px' } },
      h('span', { style: { fontSize: '12px', fontWeight: 600 } }, label),
      readBtn,
    ),
    control,
    info,
  );
  render();
  return { el, get value() { return value; }, destroy: stopWatch };
}

/** Lista de nomes recolhível (ex.: alunos não encontrados). */
export function nameList(title, names) {
  if (!names?.length) return null;
  return h('details', { class: 'mt' },
    h('summary', { class: 'small' }, `${title} (${names.length})`),
    h('div', { class: 'small muted', style: { marginTop: '4px' } }, names.join(' · ')),
  );
}

export { field };
