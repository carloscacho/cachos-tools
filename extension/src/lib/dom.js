/**
 * Helpers mínimos de DOM para montar a interface sem framework.
 *
 * h('div', { class: 'card', onclick: fn }, 'texto', filho)
 * - props começando com "on" viram listeners;
 * - "class", "style" (string ou objeto), "dataset" e atributos comuns;
 * - filhos podem ser string, número, Node, arrays ou null/false (ignorados).
 */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key.startsWith('on') && typeof value === 'function') {
        el.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (key === 'class') {
        el.className = value;
      } else if (key === 'style' && typeof value === 'object') {
        Object.assign(el.style, value);
      } else if (key === 'dataset') {
        Object.assign(el.dataset, value);
      } else if (key in el && typeof value !== 'string') {
        el[key] = value; // checked, disabled, value numérico, etc.
      } else if (key === 'value') {
        el.value = value;
      } else {
        el.setAttribute(key, value === true ? '' : String(value));
      }
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) append(el, child);
    else el.append(child instanceof Node ? child : String(child));
  }
}

/** Substitui todo o conteúdo de um elemento. */
export function mount(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

// ---------- Toasts ----------

export function toast(message, type = 'info', ms = 3200) {
  const box = document.getElementById('toasts');
  if (!box) return;
  const cls = { success: 'ok', ok: 'ok', error: 'err', err: 'err', warning: 'warn', warn: 'warn' }[type] || '';
  const el = h('div', { class: `toast ${cls}`, role: 'status' }, message);
  box.append(el);
  setTimeout(() => el.remove(), ms);
}
toast.success = (m) => toast(m, 'success');
toast.error = (m) => toast(m, 'error', 5000);
toast.warning = (m) => toast(m, 'warning', 4500);

// ---------- Arquivos / área de transferência ----------

/** Baixa um texto como arquivo. `bom` adiciona o BOM UTF-8 (Excel abre acentos certo). */
export function downloadText(filename, text, { type = 'text/csv;charset=utf-8', bom = true } = {}) {
  const parts = bom ? ['﻿', text] : [text];
  const url = URL.createObjectURL(new Blob(parts, { type }));
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function readFileText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Falha ao ler o arquivo.'));
    reader.readAsText(file, 'utf-8');
  });
}

/** Botão + input de arquivo escondido. onFile recebe (texto, arquivo). */
export function fileButton(label, accept, onFile, { cls = 'btn' } = {}) {
  const input = h('input', { type: 'file', accept, style: { display: 'none' } });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      onFile(await readFileText(file), file);
    } catch (err) {
      toast.error(err.message);
    }
  });
  const btn = h('button', { class: cls, type: 'button', onclick: () => input.click() }, label);
  return h('span', null, btn, input);
}

export async function copyText(text, okMessage = 'Copiado!') {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(okMessage);
  } catch {
    toast.error('Não foi possível copiar.');
  }
}

export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Card com título numerado opcional. */
export function card(title, ...children) {
  const step = typeof title === 'object' && title !== null && !(title instanceof Node) ? title : null;
  const heading = step
    ? h('h3', null, step.step ? h('span', { class: 'step' }, step.step) : null, step.title)
    : title ? h('h3', null, title) : null;
  return h('div', { class: 'card' }, heading, ...children);
}

export function banner(text, type = '') {
  return h('div', { class: `banner ${type}` }, text);
}

export function field(label, control) {
  return h('label', { class: 'field' }, h('span', null, label), control);
}

export function checkbox(label, checked, onChange, description) {
  const input = h('input', { type: 'checkbox', checked: !!checked, onchange: (e) => onChange(e.target.checked) });
  return h('label', { class: 'check' }, input, h('span', null, label, description ? h('small', null, description) : null));
}
