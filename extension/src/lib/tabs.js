import { h, toast } from './dom.js';

export const SITES = {
  moodle: { id: 'moodle', label: 'Moodle' },
  academico: { id: 'academico', label: 'Acadêmico' },
};

/** Identifica o sistema pela URL da aba. */
export function detectSite(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' || !u.hostname.endsWith('ifms.edu.br')) return null;
  if (u.hostname.startsWith('academico.')) return 'academico';
  return 'moodle';
}

export async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab || null;
}

/** Garante que a aba ativa é do sistema esperado; avisa e retorna null se não for. */
export async function requireTab(site) {
  const tab = await getActiveTab();
  if (!tab || detectSite(tab.url) !== site) {
    toast.warning(`Abra uma página do ${SITES[site].label} nesta aba e tente de novo.`);
    return null;
  }
  return tab;
}

function unwrap(results) {
  const first = results?.[0];
  if (!first) throw new Error('A página não respondeu.');
  if (first.error) throw new Error(first.error.message || String(first.error));
  const value = first.result;
  if (value && typeof value === 'object' && value.error) throw new Error(value.error);
  return value;
}

/**
 * Executa `func` no mundo isolado da extensão (content script) na aba.
 * Antes, injeta src/injected/lib.js, que expõe globalThis.Cachos (log, sleep,
 * fetchDoc, helpers de seção...). `func` precisa ser autocontida: é serializada.
 */
export async function runIsolated(tabId, func, args = []) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ['src/injected/lib.js'] });
  const results = await chrome.scripting.executeScript({ target: { tabId }, func, args });
  return unwrap(results);
}

/** Executa `func` no contexto da própria página (acesso a jQuery, M.cfg, etc.). */
export async function runMain(tabId, func, args = []) {
  const results = await chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', func, args });
  return unwrap(results);
}

/**
 * Painel de execução: log ao vivo, barra de progresso e botão de cancelar.
 * Os scripts injetados enviam { type: 'cachos-log', runId, level, text, progress }.
 *
 *   const runner = createRunner();
 *   container.append(runner.el);
 *   await runner.run(tab, (runId) => runIsolated(tab.id, fn, [runId, ...]));
 */
export function createRunner() {
  const logEl = h('div', { class: 'runner-log' });
  const bar = h('div');
  const progress = h('div', { class: 'progress' }, bar);
  const cancelBtn = h('button', { class: 'btn sm danger', type: 'button' }, 'Cancelar');
  const status = h('strong', null, '');
  const el = h('div', { class: 'runner', hidden: true },
    h('div', { class: 'row' }, h('div', { class: 'grow' }, status), cancelBtn),
    progress,
    logEl,
  );

  let runId = null;
  let tabId = null;
  let running = false;

  const listener = (msg) => {
    if (msg?.type !== 'cachos-log' || msg.runId !== runId) return;
    if (msg.text) line(msg.text, msg.level);
    if (typeof msg.progress === 'number') bar.style.width = `${Math.round(msg.progress * 100)}%`;
  };

  function line(text, level = 'info') {
    logEl.append(h('div', { class: level }, text));
    logEl.scrollTop = logEl.scrollHeight;
  }

  cancelBtn.addEventListener('click', () => {
    if (!running || tabId === null) return;
    chrome.tabs.sendMessage(tabId, { type: 'cachos-cancel', runId }).catch(() => {});
    line('Cancelando após o item atual…', 'warn');
    cancelBtn.disabled = true;
  });

  return {
    el,
    line,
    get running() { return running; },
    /**
     * @param {chrome.tabs.Tab} tab
     * @param {(runId: string) => Promise<any>} task
     * @param {{ label?: string }} opts
     */
    async run(tab, task, { label = 'Executando…' } = {}) {
      if (running) {
        toast.warning('Aguarde a execução atual terminar.');
        return null;
      }
      running = true;
      runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      tabId = tab.id;
      el.hidden = false;
      logEl.replaceChildren();
      bar.style.width = '0%';
      status.textContent = label;
      cancelBtn.hidden = false;
      cancelBtn.disabled = false;
      chrome.runtime.onMessage.addListener(listener);
      line('Não feche nem troque de página nesta aba até terminar.', 'warn');
      try {
        const result = await task(runId);
        status.textContent = result?.cancelled ? 'Cancelado' : 'Concluído';
        bar.style.width = '100%';
        return result;
      } catch (err) {
        status.textContent = 'Erro';
        line(err.message, 'error');
        toast.error(err.message);
        return null;
      } finally {
        chrome.runtime.onMessage.removeListener(listener);
        cancelBtn.hidden = true;
        running = false;
      }
    },
  };
}
