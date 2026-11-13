import { h, mount, toast, card, field, copyText, escapeHtml } from '../../lib/dom.js';
import { requireTab, runIsolated, createRunner } from '../../lib/tabs.js';
import { courseTargets, sectionPicker } from '../../lib/components.js';
import { confirmInline, resultBanner } from '../../lib/ui.js';
import { courseIdFromUrl } from '../../lib/moodle.js';
import { createPages } from '../../injected/moodle.js';

function extractYouTubeId(url) {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];
  for (const p of patterns) {
    const match = url.trim().match(p);
    if (match) return match[1];
  }
  return null;
}

/** Título e canal pelo oEmbed (a extensão tem permissão para youtube.com, sem CORS). */
async function fetchYouTubeTitle(id) {
  const videoUrl = `https://www.youtube.com/watch?v=${id}`;
  const resp = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(videoUrl)}`);
  if (!resp.ok) {
    throw new Error([400, 401, 403, 404].includes(resp.status)
      ? 'Vídeo não encontrado, privado ou com incorporação desativada.'
      : `YouTube respondeu ${resp.status}.`);
  }
  const data = await resp.json();
  return { title: data.title || '', author: data.author_name || '' };
}

function generateMoodleHTML(videoId, title, contentHtml = '', position = 'below') {
  const titleBlock = `  <h3 style="color:#fafafa;margin-bottom:16px;font-size:1.4em;">${escapeHtml(title)}</h3>`;
  const videoBlock = `  <div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,0.15);">
    <iframe
      src="https://www.youtube.com/embed/${videoId}?rel=0"
      style="position:absolute;top:0;left:0;width:100%;height:100%;border:none;"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowfullscreen>
    </iframe>
  </div>`;
  const textBlock = contentHtml ? `  <div style="margin:20px 0;line-height:1.6;color:#ffffff;">${contentHtml}</div>` : '';
  const blocks = position === 'above' ? [titleBlock, textBlock, videoBlock] : [titleBlock, videoBlock, textBlock];
  return `<div style="max-width:800px;margin:0 auto;padding:20px;">
${blocks.filter(Boolean).join('\n')}
</div>`;
}

/** Remove a formatação "suja" que o contenteditable às vezes deixa. */
function editorHtml(editor) {
  const html = editor.innerHTML.trim();
  return html === '<br>' || !editor.textContent.trim() ? '' : html;
}

export default {
  id: 'criador-aula',
  site: 'moodle',
  icon: '🎬',
  title: 'Criador de Aulas',
  description: 'Cria uma página com vídeo do YouTube e distribui para vários cursos.',
  hint: 'Funciona a partir de qualquer página do Moodle.',
  isHere: () => false,

  render(root, ctx) {
    let videoId = null;
    let reqSeq = 0;

    const urlInput = h('input', { type: 'url', placeholder: 'https://www.youtube.com/watch?v=…' });
    const titleInput = h('input', { type: 'text', placeholder: 'Título da aula' });
    const titleStatus = h('div', { class: 'small muted' });
    const position = h('select', null,
      h('option', { value: 'below' }, 'Texto abaixo do vídeo'),
      h('option', { value: 'above' }, 'Texto acima do vídeo'),
    );
    const editor = h('div', { class: 'editor', contenteditable: 'true' });
    const exec = (cmd, arg) => () => { editor.focus(); document.execCommand(cmd, false, arg); };

    // Link: guarda a seleção do editor antes do foco ir para o campo de URL.
    let savedRange = null;
    const linkInput = h('input', { type: 'url', class: 'grow', placeholder: 'https://…' });
    const linkRow = h('div', { class: 'row', hidden: true, style: { marginBottom: '4px' } },
      linkInput,
      h('button', {
        class: 'btn sm', type: 'button',
        onclick: () => {
          const url = linkInput.value.trim();
          linkRow.hidden = true;
          if (!url || !savedRange) return;
          editor.focus();
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(savedRange);
          if (sel.isCollapsed) document.execCommand('insertText', false, url);
          if (sel.isCollapsed) {
            // Texto recém-inserido: seleciona para virar link.
            const r = sel.getRangeAt(0);
            r.setStart(r.endContainer, Math.max(0, r.endOffset - url.length));
          }
          document.execCommand('createLink', false, url);
          updatePreview();
        },
      }, 'Inserir'),
    );
    const bar = h('div', { class: 'editor-bar' },
      h('button', { class: 'btn sm', type: 'button', title: 'Negrito', onclick: exec('bold') }, h('b', null, 'B')),
      h('button', { class: 'btn sm', type: 'button', title: 'Itálico', onclick: exec('italic') }, h('i', null, 'I')),
      h('button', { class: 'btn sm', type: 'button', title: 'Sublinhado', onclick: exec('underline') }, h('u', null, 'U')),
      h('button', { class: 'btn sm', type: 'button', title: 'Lista', onclick: exec('insertUnorderedList') }, '• Lista'),
      h('button', { class: 'btn sm', type: 'button', title: 'Lista numerada', onclick: exec('insertOrderedList') }, '1. Lista'),
      h('button', {
        class: 'btn sm', type: 'button', title: 'Link',
        onmousedown: (e) => e.preventDefault(), // mantém a seleção no editor
        onclick: () => {
          const sel = window.getSelection();
          const inEditor = sel.rangeCount && editor.contains(sel.getRangeAt(0).commonAncestorContainer);
          if (!inEditor) return toast.warning('Selecione um trecho do texto (ou posicione o cursor) no editor.');
          savedRange = sel.getRangeAt(0).cloneRange();
          linkInput.value = '';
          linkRow.hidden = false;
          linkInput.focus();
        },
      }, '🔗 Link'),
      h('button', { class: 'btn sm', type: 'button', title: 'Limpar formatação', onclick: exec('removeFormat') }, 'Limpar'),
    );
    // Clicar nos botões não tira a seleção do editor.
    bar.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });

    const preview = h('iframe', { class: 'preview-frame', sandbox: '', title: 'Prévia' });
    const thumb = h('img', { alt: '', style: { width: '100%', borderRadius: '8px', display: 'none', marginTop: '6px' } });

    const targets = courseTargets();
    const section = sectionPicker({ label: 'Seção de destino' });
    ctx.onDestroy(targets.destroy);
    ctx.onDestroy(section.destroy);
    const runner = createRunner();
    const result = h('div');

    function currentHtml() {
      const title = titleInput.value.trim().replace(/\n/g, ' ');
      if (!videoId || !title) return '';
      return generateMoodleHTML(videoId, title, editorHtml(editor), position.value);
    }

    function updatePreview() {
      const html = currentHtml();
      if (!html) {
        preview.srcdoc = '<p style="font:13px system-ui;color:#aaa;padding:12px">Informe o vídeo e o título para ver a prévia.</p>';
        return;
      }
      // Prévia sem scripts: troca o player por uma miniatura.
      const previewHtml = html.replace(/<iframe[\s\S]*?<\/iframe>/,
        `<img src="https://i.ytimg.com/vi/${videoId}/hqdefault.jpg" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">`);
      preview.srcdoc = `<body style="margin:0;background:#1f2230;font-family:system-ui">${previewHtml}</body>`;
    }

    urlInput.addEventListener('input', async () => {
      const id = extractYouTubeId(urlInput.value);
      if (id === videoId) return;
      videoId = id;
      thumb.style.display = id ? 'block' : 'none';
      if (id) thumb.src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      updatePreview();
      if (!id) { titleStatus.textContent = urlInput.value.trim() ? 'Link do YouTube não reconhecido.' : ''; return; }
      const seq = ++reqSeq;
      titleStatus.textContent = 'Buscando título…';
      try {
        const { title, author } = await fetchYouTubeTitle(id);
        if (seq !== reqSeq) return;
        titleInput.value = title;
        titleStatus.textContent = author ? `Canal: ${author}` : '';
        updatePreview();
      } catch (err) {
        if (seq !== reqSeq) return;
        titleStatus.textContent = `${err.message} Digite o título manualmente.`;
      }
    });
    titleInput.addEventListener('input', updatePreview);
    position.addEventListener('change', updatePreview);
    editor.addEventListener('input', updatePreview);

    async function run(mode) {
      const html = currentHtml();
      if (!html) return toast.warning('Informe o vídeo e o título.');
      const tab = await requireTab('moodle');
      if (!tab) return;
      let ids;
      if (mode === 'current') {
        const id = courseIdFromUrl(tab.url);
        if (!id) return toast.warning('Abra a página do curso (course/view.php?id=…) nesta aba.');
        ids = [id];
      } else {
        ids = targets.getIds();
        if (ids.length === 0) return toast.warning('Informe ao menos um curso de destino.');
        const anchor = root.querySelector('[data-run="all"]');
        if (!(await confirmInline(anchor, `Criar a página na seção ${section.value} de ${ids.length} curso(s)?`, 'Criar'))) return;
      }
      mount(result);
      const title = titleInput.value.trim().replace(/\n/g, ' ');
      const res = await runner.run(tab, (runId) => runIsolated(tab.id, createPages, [runId, ids, section.value, title, html]), { label: 'Criando páginas…' });
      if (res) {
        mount(result, resultBanner({ ...res, total: ids.length }));
        if (mode === 'current' && res.ok) chrome.tabs.reload(tab.id);
      }
    }

    mount(root,
      card({ step: 1, title: 'Vídeo' },
        field('Link do YouTube', urlInput),
        thumb,
        field('Título da aula', titleInput),
        titleStatus,
      ),
      card({ step: 2, title: 'Texto da aula (opcional)' },
        bar, linkRow, editor,
        h('div', { class: 'mt' }, field('Posição do texto', position)),
        h('div', { class: 'small muted', style: { marginBottom: '4px' } }, 'Prévia (o player aparece como miniatura):'),
        preview,
        h('button', {
          class: 'btn sm mt',
          onclick: () => {
            const html = currentHtml();
            if (!html) return toast.warning('Informe o vídeo e o título.');
            copyText(html, 'HTML copiado! Cole no editor do Moodle (modo código </>).');
          },
        }, 'Copiar HTML'),
      ),
      card({ step: 3, title: 'Publicar' },
        section.el,
        h('button', { class: 'btn block', onclick: () => run('current') }, 'Criar só no curso aberto'),
        h('hr'),
        targets.el,
        h('button', { class: 'btn primary block mt', dataset: { run: 'all' }, onclick: () => run('all') }, 'Distribuir para os cursos'),
        runner.el,
        result,
      ),
    );
    updatePreview();
  },
};
