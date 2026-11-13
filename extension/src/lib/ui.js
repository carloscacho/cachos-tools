import { h } from './dom.js';

/**
 * Confirmação dentro do painel (substitui window.confirm).
 * Mostra a pergunta logo depois de `anchor` e resolve true/false.
 */
export function confirmInline(anchor, message, confirmLabel = 'Confirmar') {
  const container = anchor.closest('.card') || anchor.parentElement;
  container.querySelector(':scope > .confirm-inline')?.remove();
  return new Promise((resolve) => {
    const done = (value) => { box.remove(); resolve(value); };
    const box = h('div', { class: 'banner warn confirm-inline mt' },
      h('div', { style: { marginBottom: '6px', whiteSpace: 'pre-line' } }, message),
      h('div', { class: 'row' },
        h('button', { class: 'btn sm primary', type: 'button', onclick: () => done(true) }, confirmLabel),
        h('button', { class: 'btn sm', type: 'button', onclick: () => done(false) }, 'Cancelar'),
      ),
    );
    container.append(box);
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}

/** Resumo final de uma execução em lote. */
export function resultBanner({ ok = 0, total = 0, failed = [], cancelled = false, noun = 'curso(s)' }) {
  const type = cancelled ? 'warn' : failed.length ? 'warn' : 'ok';
  const text = cancelled
    ? `Cancelado: ${ok} ${noun} concluído(s) antes de parar.`
    : `✅ ${ok} de ${total} ${noun} sem erros.` + (failed.length ? ` ❌ Com problemas: ${failed.join(', ')}.` : '');
  return h('div', { class: `banner ${type} mt` }, text);
}
