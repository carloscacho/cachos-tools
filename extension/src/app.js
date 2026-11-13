import { h, mount } from './lib/dom.js';
import { SITES, detectSite, getActiveTab } from './lib/tabs.js';

import coletorNotas from './tools/moodle/coletor-notas.js';
import preenchedorNotas from './tools/moodle/preenchedor-notas.js';
import criadorAula from './tools/moodle/criador-aula.js';
import copiadorRecursos from './tools/moodle/copiador-recursos.js';
import copiadorSecoes from './tools/moodle/copiador-secoes.js';
import gruposCursos from './tools/moodle/grupos-cursos.js';
import coletorPlano from './tools/academico/coletor-plano.js';
import preenchedorDiario from './tools/academico/preenchedor-diario.js';
import preenchedorNotasAcademico from './tools/academico/preenchedor-notas.js';
import avaliacoes from './tools/academico/avaliacoes.js';
import preenchedorProposta from './tools/academico/preenchedor-proposta.js';

const TOOLS = [
  coletorNotas, preenchedorNotas, criadorAula, copiadorRecursos, copiadorSecoes, gruposCursos,
  coletorPlano, preenchedorDiario, preenchedorNotasAcademico, avaliacoes, preenchedorProposta,
];

const main = document.getElementById('main');
const siteTabs = document.getElementById('site-tabs');
const pageStatus = document.getElementById('page-status');

const state = {
  site: 'moodle',
  tool: null,      // ferramenta aberta
  url: '',         // URL da aba ativa ('' se não for um site permitido)
  userPickedSite: false,
};

let destroyers = [];
let tabListeners = [];
let pageBanner = null;

function remember(key, value) {
  try { localStorage.setItem(key, value); } catch { /* sem armazenamento: tudo bem */ }
}
function recall(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

// ---------- Aba ativa ----------

async function refreshTab() {
  const tab = await getActiveTab().catch(() => null);
  state.url = tab?.url || '';
  const site = detectSite(state.url);

  pageStatus.textContent = site
    ? `${SITES[site].label} · ${new URL(state.url).pathname}`
    : 'Abra uma página do Moodle ou do Acadêmico';

  if (!state.tool && site && !state.userPickedSite) state.site = site;

  renderTabs();
  if (state.tool) {
    updatePageBanner();
    tabListeners.forEach(fn => { try { fn(state.url); } catch (err) { console.error(err); } });
  } else {
    renderList();
  }
}

chrome.tabs.onActivated.addListener(() => refreshTab());
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (tab.active && (info.url || info.status === 'complete')) refreshTab();
});
chrome.windows.onFocusChanged.addListener(() => refreshTab());

// ---------- Cabeçalho ----------

function renderTabs() {
  const activeSite = detectSite(state.url);
  mount(siteTabs, Object.values(SITES).map(site => h('button', {
    class: 'site-tab',
    role: 'tab',
    'aria-selected': String(state.site === site.id),
    onclick: () => {
      state.site = site.id;
      state.userPickedSite = true;
      remember('site', site.id);
      closeTool();
    },
  }, site.label, activeSite === site.id ? h('span', { class: 'dot', title: 'Aba atual' }) : null)));
}

// ---------- Lista ----------

function renderList() {
  const tools = TOOLS.filter(t => t.site === state.site);
  const here = detectSite(state.url) === state.site;
  mount(main, h('div', { class: 'tool-list' }, tools.map(tool => h('button', {
    class: 'tool-item',
    onclick: () => openTool(tool),
  },
  h('div', { class: 'tool-icon' }, tool.icon),
  h('div', null,
    h('div', { class: 'tool-title' }, tool.title),
    h('div', { class: 'tool-desc' }, tool.description),
  ),
  here && tool.isHere?.(state.url) ? h('span', { class: 'here' }, 'Aqui') : null,
  ))));
}

// ---------- Ferramenta ----------

function updatePageBanner() {
  if (!pageBanner || !state.tool) return;
  const tool = state.tool;
  const site = detectSite(state.url);
  if (site !== tool.site) {
    pageBanner.className = 'banner warn';
    pageBanner.textContent = `Abra uma página do ${SITES[tool.site].label} nesta aba.` + (tool.hint ? ` ${tool.hint}` : '');
  } else if (tool.isHere?.(state.url)) {
    pageBanner.className = 'banner ok';
    pageBanner.textContent = '✓ Página certa aberta.';
  } else if (tool.hint) {
    pageBanner.className = 'banner';
    pageBanner.textContent = tool.hint;
  } else {
    pageBanner.className = 'banner';
    pageBanner.hidden = true;
    return;
  }
  pageBanner.hidden = false;
}

function cleanup() {
  destroyers.forEach(fn => { try { fn?.(); } catch (err) { console.error(err); } });
  destroyers = [];
  tabListeners = [];
}

function openTool(tool) {
  cleanup();
  state.tool = tool;
  state.site = tool.site;
  remember('tool', tool.id);
  renderTabs();

  pageBanner = h('div', { class: 'banner' });
  const body = h('div');
  mount(main,
    h('div', { class: 'tool-head' },
      h('button', { class: 'back', title: 'Voltar', onclick: closeTool }, '←'),
      h('div', null, h('h2', null, `${tool.icon} ${tool.title}`), h('p', null, tool.description)),
    ),
    pageBanner,
    body,
  );
  updatePageBanner();

  const ctx = {
    onDestroy: (fn) => destroyers.push(fn),
    onTabChange: (fn) => tabListeners.push(fn),
  };
  try {
    tool.render(body, ctx);
  } catch (err) {
    console.error(err);
    mount(body, h('div', { class: 'banner err' }, `Erro ao abrir a ferramenta: ${err.message}`));
  }
  window.scrollTo(0, 0);
}

function closeTool() {
  cleanup();
  state.tool = null;
  pageBanner = null;
  remember('tool', '');
  renderTabs();
  renderList();
}

// ---------- Início ----------

(async () => {
  const savedSite = recall('site');
  if (savedSite && SITES[savedSite]) state.site = savedSite;
  await refreshTab();
  const savedTool = TOOLS.find(t => t.id === recall('tool'));
  if (savedTool) openTool(savedTool);
})();
