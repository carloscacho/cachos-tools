/**
 * Biblioteca injetada nas páginas (mundo isolado da extensão), antes de cada
 * função de src/injected/*.js. Expõe globalThis.Cachos.
 * É um script clássico (sem import/export) e pode ser injetado várias vezes.
 */
(() => {
  if (globalThis.Cachos && globalThis.Cachos.version === 1) return;

  const cancelled = new Set();
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'cachos-cancel' && msg.runId) cancelled.add(msg.runId);
  });

  /** Canal de progresso/log para o painel lateral. */
  function run(runId) {
    return {
      log(level, text, progress) {
        const fn = level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'log';
        if (text) console[fn]("[Cacho's Tools] " + text);
        chrome.runtime.sendMessage({ type: 'cachos-log', runId, level, text, progress }).catch(() => {});
      },
      progress(value) {
        chrome.runtime.sendMessage({ type: 'cachos-log', runId, progress: value }).catch(() => {});
      },
      get cancelled() {
        return cancelled.has(runId);
      },
    };
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function fetchDoc(url) {
    const resp = await fetch(url, { credentials: 'same-origin' });
    const html = await resp.text();
    return { resp, doc: new DOMParser().parseFromString(html, 'text/html') };
  }

  /** Define o valor de input/textarea de forma que frameworks (jQuery etc.) percebam. */
  function setNativeValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    el.focus();
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
  }

  function normalize(text) {
    return String(text || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .trim();
  }

  // ---------- Moodle: seções (Moodle 3.x li#section-N e 4.x data-number) ----------

  const SECTION_SELECTOR = 'li.section[id^="section-"], li.course-section, li[data-for="section"]';

  function sectionNumberOf(el) {
    let n = el.getAttribute('data-number');
    if (n === null) n = el.getAttribute('data-sectionnum');
    if (n === null) {
      const m = (el.id || '').match(/^section-(\d+)$/);
      if (m) n = m[1];
    }
    const num = n === null ? NaN : parseInt(n, 10);
    return isNaN(num) ? null : num;
  }

  function listSections(doc) {
    const out = new Map();
    doc.querySelectorAll(SECTION_SELECTOR).forEach((el) => {
      if (el.closest('#courseindex, .courseindex, .drawer')) return;
      const num = sectionNumberOf(el);
      if (num === null || out.has(num)) return;
      out.set(num, el);
    });
    return out;
  }

  function cleanSectionName(text) {
    let name = String(text || '').replace(/\s+/g, ' ').trim();
    const rep = name.match(/^Selecionar seção (.+?) Contrair Expandir \1(?: |$)/);
    if (rep) return rep[1];
    name = name.replace(/^Selecionar seção /, '');
    const cut = name.indexOf(' Contrair Expandir ');
    return cut > 0 ? name.slice(0, cut) : name;
  }

  function textWithoutHidden(node) {
    const clone = node.cloneNode(true);
    clone
      .querySelectorAll('.accesshide, .sr-only, .visually-hidden, .badge, button, .dropdown, .action-menu, .icons-collapse-expand, input, label')
      .forEach((x) => x.remove());
    return clone.textContent;
  }

  function sectionNameOf(el, num) {
    let name = el.getAttribute('data-sectionname') || '';
    if (!name.trim()) {
      const nameEl = el.querySelector('h3.sectionname') || el.querySelector('.sectionname') || el.querySelector('[data-for="section_title"]');
      if (nameEl) name = textWithoutHidden(nameEl);
    }
    if (!name.trim()) name = el.getAttribute('aria-label') || '';
    name = cleanSectionName(name);
    return name || (num === 0 ? 'Geral' : 'Seção ' + num);
  }

  function sectionDbId(el) {
    const d = el.getAttribute('data-id');
    if (d && /^\d+$/.test(d)) return d;
    const a = el.querySelector('a[href*="editsection.php?id="]');
    const m = a ? a.getAttribute('href').match(/editsection\.php\?id=(\d+)/) : null;
    return m ? m[1] : null;
  }

  function currentCourseId() {
    const m = location.href.match(/[?&]id=(\d+)/) || document.body.className.match(/\bcourse-(\d+)\b/);
    return m ? m[1] : '';
  }

  /** sesskey sem precisar do mundo da página (fallback quando M.cfg não está acessível). */
  function findSesskey() {
    const input = document.querySelector('input[name="sesskey"]');
    if (input && input.value) return input.value;
    const link = document.querySelector('a[href*="sesskey="]');
    const m = link ? link.getAttribute('href').match(/sesskey=([A-Za-z0-9]+)/) : null;
    return m ? m[1] : '';
  }

  globalThis.Cachos = {
    version: 1,
    run,
    sleep,
    fetchDoc,
    setNativeValue,
    normalize,
    SECTION_SELECTOR,
    sectionNumberOf,
    listSections,
    cleanSectionName,
    sectionNameOf,
    sectionDbId,
    currentCourseId,
    findSesskey,
  };
})();
