export function generateResourceCopierConsoleScript(courseIds, section) {
  const MOODLE_BASE = 'https://presencial.ifms.edu.br';
  return `// Cacho's Tools - Copiador de Recursos Genérico
// Execute no console (F12) na página de edição do recurso que deseja copiar.

(async function() {
  const courseIds = ${JSON.stringify(courseIds)};
  const section = ${section};
  const BASE = ${JSON.stringify(MOODLE_BASE)};
  
  const sourceForm = document.querySelector('form.mform');
  if (!sourceForm) {
    alert('Erro: Formulário Moodle não encontrado. Certifique-se de estar na página de edição do recurso (ex: modedit.php?update=...).');
    return;
  }
  
  const sourceFd = new FormData(sourceForm);
  const modulename = sourceFd.get('modulename');
  if (!modulename) {
    alert('Erro: Não foi possível determinar o tipo do recurso. O campo "modulename" está ausente.');
    return;
  }
  
  console.log('[Copiar] Iniciando cópia do recurso "' + modulename + '" para ' + courseIds.length + ' cursos...');
  let ok = 0, fail = 0;
  
  const ignoreKeys = ['course', 'update', 'context', 'sesskey', 'pageurl', 'return', 'sr', 'submitbutton', 'cancel'];
  
  for (let i = 0; i < courseIds.length; i++) {
    const cid = courseIds[i];
    const progress = '[' + (i+1) + '/' + courseIds.length + ']';
    
    try {
      console.log(progress + ' Obtendo formulário em branco do curso ' + cid + '...');
      const targetFormUrl = BASE + '/course/modedit.php?add=' + modulename + '&type=&course=' + cid + '&section=' + section + '&return=0&sr=0';
      const formResp = await fetch(targetFormUrl, { credentials: 'same-origin' });
      const formHtml = await formResp.text();
      
      const parser = new DOMParser();
      const doc = parser.parseFromString(formHtml, 'text/html');
      const targetForm = doc.querySelector('form.mform');
      
      if (!targetForm) {
        console.error(progress + ' ❌ Formulário não encontrado no curso ' + cid + '. Sem permissão?');
        fail++;
        continue;
      }
      
      console.log(progress + ' Clonando configurações para o curso ' + cid + '...');
      const targetFd = new FormData(targetForm);
      
      for (const [key, value] of sourceFd.entries()) {
        if (ignoreKeys.includes(key)) continue;
        if (key.includes('itemid')) continue;
        
        targetFd.delete(key);
        targetFd.set(key, value);
      }
      
      targetFd.set('add', modulename);
      targetFd.set('course', cid);
      targetFd.set('section', String(section));
      targetFd.delete('update');
      targetFd.delete('submitbutton');
      targetFd.append('submitbutton2', 'Salvar e voltar ao curso');
      
      const postResp = await fetch(targetFormUrl, {
        method: 'POST',
        body: targetFd,
        credentials: 'same-origin',
        redirect: 'follow'
      });
      
      const resultHtml = await postResp.text();
      const success = resultHtml.includes('course/view.php') || postResp.redirected || !resultHtml.includes('mform');
      
      if (success) {
        console.log(progress + ' ✅ Sucesso!');
        ok++;
      } else {
        console.error(progress + ' ❌ Formulário retornou com erros de validação.');
        fail++;
      }
    } catch (err) {
      console.error(progress + ' ❌ Erro:', err.message);
      fail++;
    }
    
    if (i < courseIds.length - 1) {
      await new Promise(r => setTimeout(r, 500));
    }
  }
  
  const msg = 'Cópia concluída!\\n\\n✅ Sucesso: ' + ok + (fail > 0 ? '\\n❌ Falhas: ' + fail : '') + '\\n\\nCursos: ' + courseIds.join(', ');
  console.log('[Copiar] ' + msg.replace(/\\n/g, ' | '));
  alert(msg);
})();`;
}

export function generateResourceCopierBookmarklet(courseIds, section) {
  return toBookmarklet(generateResourceCopierConsoleScript(courseIds, section));
}

/**
 * Converte um script de console em URL de favorito (bookmarklet).
 * Remove apenas comentários de linha inteira — remover qualquer "//" quebrava
 * URLs como "https://..." dentro do script. Os scripts usados aqui não podem
 * ter comentários no fim da linha, pois as quebras de linha são colapsadas.
 */
export function toBookmarklet(script) {
  const minified = script
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return 'javascript:' + encodeURIComponent(minified);
}

// ============================================
// CRIADOR DE AULAS
// ============================================

export function generateMoodleCreateScript(title, htmlContent) {
  return `// Execute no console (F12) na página inicial de um curso no Moodle
(async function() {
  const courseId = window.location.href.match(/[?&]id=(\\d+)/)?.[1] || document.body.className.match(/course-(\\d+)/)?.[1];
  if (!courseId) {
    alert("Não foi possível identificar o ID do curso. Certifique-se de estar na página inicial de um curso.");
    return;
  }

  const title = ${jsString(title.replace(/\n/g, ' '))};
  const html = ${jsString(htmlContent)};
  
  const BASE = 'https://presencial.ifms.edu.br';
  console.log('Obtendo formulário do curso ' + courseId + '...');
  
  try {
    const formResp = await fetch(BASE + '/course/modedit.php?add=page&type=&course=' + courseId + '&section=0&return=0&sr=0');
    const formHtml = await formResp.text();
    const doc = new DOMParser().parseFromString(formHtml, 'text/html');
    const form = doc.querySelector('form.mform');
    if (!form) throw new Error("Formulário de criação não encontrado.");
    
    const fd = new FormData(form);
    fd.set('name', title);
    fd.set('page[text]', html);
    fd.set('display', '5');
    fd.set('submitbutton2', 'Salvar e voltar ao curso');
    
    console.log('Enviando página...');
    const postResp = await fetch(BASE + '/course/modedit.php', { method: 'POST', body: fd, redirect: 'follow' });
    
    if (postResp.ok) {
      alert("✅ Aula criada com sucesso!");
      window.location.reload();
    } else {
      alert("❌ Falha ao salvar a aula.");
    }
  } catch (err) {
    alert("❌ Erro: " + err.message);
  }
})();`;
}

/** Literal JS seguro para embutir qualquer texto num script gerado. */
function jsString(value) {
  return JSON.stringify(String(value ?? ''))
    .replaceAll(String.fromCharCode(0x2028), '\\u2028')
    .replaceAll(String.fromCharCode(0x2029), '\\u2029');
}

export function generateDistributeConsoleScript(courseIds, section, title, htmlContent) {
  return `// Cacho's Tools - Distribuição de Aulas
// Execute no console do navegador (F12)
(async function() {
  const courseIds = ${JSON.stringify(courseIds)};
  const section = ${Number(section) || 0};
  const title = ${jsString(title.replace(/\n/g, ' '))};
  const html = ${jsString(htmlContent)};
  
  const BASE = 'https://presencial.ifms.edu.br';
  
  console.log('[Distribuir] Iniciando distribuição para ' + courseIds.length + ' cursos...');
  let ok = 0, fail = 0;
  
  for (let i = 0; i < courseIds.length; i++) {
    const cid = courseIds[i];
    const progress = '[' + (i+1) + '/' + courseIds.length + ']';
    try {
      console.log(progress + ' Obtendo formulário do curso ' + cid + '...');
      const formUrl = BASE + '/course/modedit.php?add=page&type=&course=' + cid + '&section=' + section + '&return=0&sr=0';
      const formResp = await fetch(formUrl, { credentials: 'same-origin' });
      const formHtml = await formResp.text();
      
      const doc = new DOMParser().parseFromString(formHtml, 'text/html');
      const form = doc.querySelector('form.mform');
      if (!form) {
        console.error(progress + ' ❌ Formulário não encontrado no curso ' + cid);
        fail++;
        continue;
      }
      
      console.log(progress + ' Criando página no curso ' + cid + '...');
      const fd = new FormData(form);
      fd.set('name', title);
      fd.set('page[text]', html);
      fd.set('display', '5');
      fd.set('submitbutton2', 'Salvar e voltar ao curso');
      fd.delete('submitbutton');
      fd.delete('cancel');
      
      const postResp = await fetch(formUrl, {
        method: 'POST',
        body: fd,
        credentials: 'same-origin',
        redirect: 'follow'
      });
      
      const resHtml = await postResp.text();
      const success = resHtml.includes('course/view.php') || postResp.redirected || !resHtml.includes('mform');
      
      if (success) {
        console.log(progress + ' ✅ Sucesso!');
        ok++;
      } else {
        console.error(progress + ' ❌ Erro de validação ao salvar.');
        fail++;
      }
    } catch(err) {
      console.error(progress + ' ❌ Erro de requisição:', err.message);
      fail++;
    }
    
    if (i < courseIds.length - 1) {
      await new Promise(r => setTimeout(r, 500));
    }
  }
  
  const msg = '[Distribuir] Distribuição concluída!\\n✅ Sucesso: ' + ok + '\\n❌ Falhas: ' + fail;
  console.log(msg);
  alert(msg);
})();`;
}

export function generateChainBookmarkletScript(courseIds, section, title, htmlContent) {
  return toBookmarklet(generateDistributeConsoleScript(courseIds, section, title, htmlContent));
}

// ============================================
// SEÇÕES (coletor + copiador)
// ============================================

/**
 * Funções de DOM compartilhadas para localizar seções na página do curso.
 * Funciona com Moodle 3.x (li#section-N) e 4.x (data-for="section" data-number).
 * Ignora o índice lateral do curso (#courseindex).
 */
const SECTION_DOM_HELPERS = String.raw`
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
  const SECTION_SELECTOR = 'li.section[id^="section-"], li.course-section, li[data-for="section"]';
  function listSections(doc) {
    const out = new Map();
    doc.querySelectorAll(SECTION_SELECTOR).forEach(function(el) {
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
    clone.querySelectorAll('.accesshide, .sr-only, .visually-hidden, .badge, button, .dropdown, .action-menu, .icons-collapse-expand, input, label').forEach(function(x) { x.remove(); });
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
  function currentCourseId() {
    const m = location.href.match(/[?&]id=(\d+)/) || document.body.className.match(/\bcourse-(\d+)\b/);
    return m ? m[1] : '';
  }
`;

/**
 * Script de console/favorito que lê as seções (número + nome) da página do curso
 * e copia um JSON para colar no Cacho's Tools.
 */
export const SECTION_COLLECTOR_SCRIPT = String.raw`// Cacho's Tools - Coletor de Seções
// Execute na página inicial de uma disciplina no Moodle (course/view.php?id=...).
(function() {
` + SECTION_DOM_HELPERS + String.raw`
  if (location.pathname.indexOf('/course/view.php') === -1) {
    alert('Abra a página inicial da disciplina (course/view.php?id=...) e execute de novo.');
    return;
  }
  const map = listSections(document);
  if (map.size === 0) {
    alert('Nenhuma seção encontrada nesta página.');
    return;
  }
  const sections = Array.from(map.entries())
    .sort(function(a, b) { return a[0] - b[0]; })
    .map(function(e) { return { number: e[0], name: sectionNameOf(e[1], e[0]) }; });
  const h1 = document.querySelector('.page-header-headings h1, #page-header h1, h1');
  const payload = JSON.stringify({ type: 'cachos-sections', courseId: currentCourseId(), courseName: h1 ? h1.textContent.trim() : '', sections: sections });
  const msg = sections.length + ' seções copiadas! Agora cole no Cacho\'s Tools.';
  console.table(sections);
  function fallback() {
    if (typeof copy === 'function') {
      copy(payload);
      alert(msg);
    } else {
      window.prompt('Copie o texto abaixo (Ctrl+C) e cole no Cacho\'s Tools:', payload);
    }
  }
  if (navigator.clipboard && document.hasFocus()) {
    navigator.clipboard.writeText(payload).then(function() { alert(msg); }, fallback);
  } else {
    fallback();
  }
})();`;

export const SECTION_COLLECTOR_BOOKMARKLET = toBookmarklet(SECTION_COLLECTOR_SCRIPT);

/**
 * Copiador de Seções: executado na página do curso de ORIGEM.
 * Lê a seção de origem (nome/descrição e recursos) e recria em cada curso destino,
 * criando a seção no destino se ela ainda não existir.
 */
export function generateSectionCopierConsoleScript(courseIds, sourceSection, targetSection, { copyName = true, copyModules = true } = {}) {
  const cfg = JSON.stringify({
    courseIds: courseIds.map(String),
    sourceSection: Number(sourceSection) || 0,
    targetSection: Number(targetSection ?? sourceSection) || 0,
    copyName: !!copyName,
    copyModules: !!copyModules,
  });

  return String.raw`// Cacho's Tools - Copiador de Seções
// Execute no console (F12) na página inicial do curso de ORIGEM (course/view.php?id=...).
(async function() {
  const CFG = ${cfg};
  const BASE = location.origin;
` + SECTION_DOM_HELPERS + String.raw`
  function sectionDbId(el) {
    const d = el.getAttribute('data-id');
    if (d && /^\d+$/.test(d)) return d;
    const a = el.querySelector('a[href*="editsection.php?id="]');
    const m = a ? a.getAttribute('href').match(/editsection\.php\?id=(\d+)/) : null;
    return m ? m[1] : null;
  }
  async function fetchDoc(url) {
    const resp = await fetch(url, { credentials: 'same-origin' });
    const html = await resp.text();
    return { resp: resp, doc: new DOMParser().parseFromString(html, 'text/html') };
  }
  function isKept(key, keep) {
    return keep.indexOf(key) !== -1 || key.indexOf('itemid') !== -1 || key.indexOf('_qf__') === 0;
  }
  function mergeForm(targetForm, sourceFd, keep) {
    const fd = new FormData(targetForm);
    targetForm.querySelectorAll('input[type="checkbox"][name]').forEach(function(cb) {
      if (!isKept(cb.name, keep) && !sourceFd.has(cb.name)) fd.delete(cb.name);
    });
    const seen = new Set();
    for (const pair of sourceFd.entries()) {
      const key = pair[0];
      const value = pair[1];
      if (isKept(key, keep) || value instanceof File) continue;
      if (!seen.has(key)) {
        fd.delete(key);
        seen.add(key);
      }
      fd.append(key, value);
    }
    return fd;
  }
  async function postForm(form, fd, pageUrl) {
    const action = new URL(form.getAttribute('action') || pageUrl, pageUrl).href;
    const resp = await fetch(action, { method: 'POST', body: fd, credentials: 'same-origin', redirect: 'follow' });
    const html = await resp.text();
    if (/\/course\/view\.php/.test(resp.url)) return { ok: true };
    const doc = new DOMParser().parseFromString(html, 'text/html');
    if (!doc.querySelector('form.mform')) return { ok: true };
    const err = doc.querySelector('.invalid-feedback:not(:empty), .error:not(:empty), .alert-danger');
    return { ok: false, error: err ? err.textContent.replace(/\s+/g, ' ').trim() : 'o formulário voltou com erros' };
  }
  function sleep(ms) { return new Promise(function(r) { setTimeout(r, ms); }); }

  const srcCourseId = currentCourseId();
  if (location.pathname.indexOf('/course/view.php') === -1 || !srcCourseId) {
    alert('Abra a página inicial do curso de ORIGEM (course/view.php?id=...) e execute de novo.');
    return;
  }
  const sesskey = (window.M && M.cfg && M.cfg.sesskey) || '';
  const srcEl = listSections(document).get(CFG.sourceSection);
  if (!srcEl) {
    alert('A seção ' + CFG.sourceSection + ' não foi encontrada nesta página.');
    return;
  }
  const srcName = sectionNameOf(srcEl, CFG.sourceSection);
  const targets = CFG.courseIds.filter(function(id) { return id !== String(srcCourseId); });
  if (targets.length === 0) {
    alert('Nenhum curso de destino (o curso atual é ignorado).');
    return;
  }
  if (!confirm('Copiar a seção ' + CFG.sourceSection + ' ("' + srcName + '") para a seção ' + CFG.targetSection + ' de ' + targets.length + ' curso(s)?')) return;

  let srcSectionFd = null;
  if (CFG.copyName) {
    const srcDbId = sectionDbId(srcEl);
    if (srcDbId) {
      const r = await fetchDoc(BASE + '/course/editsection.php?id=' + srcDbId + '&sr=0');
      const f = r.doc.querySelector('form.mform');
      if (f) srcSectionFd = new FormData(f);
    }
    if (!srcSectionFd) console.warn('[Seções] Não consegui ler nome/descrição da seção de origem. Ative o "Modo de edição" e rode de novo para copiar o nome. Seguindo só com os recursos.');
  }

  const modules = [];
  if (CFG.copyModules) {
    const items = srcEl.querySelectorAll('li.activity[id^="module-"]');
    for (const li of items) {
      if (li.closest(SECTION_SELECTOR) !== srcEl) continue;
      if (/\bmodtype_subsection\b/.test(li.className)) continue;
      const cmid = (li.id.match(/^module-(\d+)$/) || [])[1];
      if (!cmid) continue;
      const r = await fetchDoc(BASE + '/course/modedit.php?update=' + cmid + '&return=0&sr=0');
      const f = r.doc.querySelector('form.mform');
      if (!f) {
        console.warn('[Seções] Não consegui abrir o recurso ' + cmid + ' para edição. Pulando.');
        continue;
      }
      const fd = new FormData(f);
      const modulename = fd.get('modulename');
      if (!modulename) continue;
      modules.push({ cmid: cmid, modulename: String(modulename), name: String(fd.get('name') || modulename), fd: fd });
    }
    console.log('[Seções] ' + modules.length + ' recurso(s) lido(s) da seção de origem:', modules.map(function(m) { return m.modulename + ': ' + m.name; }));
  }

  const MOD_KEEP = ['course', 'coursemodule', 'section', 'module', 'modulename', 'instance', 'add', 'update', 'return', 'sr', 'sesskey', 'context', 'pageurl', 'submitbutton', 'submitbutton2', 'cancel', 'groupingid', 'gradecat', 'availabilityconditionsjson'];
  const SEC_KEEP = ['id', 'sr', 'sesskey', 'submitbutton', 'cancel', 'availabilityconditionsjson'];
  let okCourses = 0;
  const failed = [];

  for (let i = 0; i < targets.length; i++) {
    const cid = targets[i];
    const tag = '[' + (i + 1) + '/' + targets.length + '] Curso ' + cid;
    let problems = 0;
    try {
      let page = await fetchDoc(BASE + '/course/view.php?id=' + cid);
      let sections = listSections(page.doc);
      if (sections.size === 0) throw new Error('não consegui ler as seções (sem acesso?)');

      if (!sections.has(CFG.targetSection)) {
        const max = Math.max.apply(null, Array.from(sections.keys()));
        const missing = CFG.targetSection - max;
        if (missing <= 0 || !sesskey) throw new Error('a seção ' + CFG.targetSection + ' não existe e não consegui criá-la');
        console.log(tag + ': criando ' + missing + ' seção(ões) no fim do curso...');
        await fetch(BASE + '/course/changenumsections.php?courseid=' + cid + '&insertsection=0&numsections=' + missing + '&sectionreturn=0&sesskey=' + sesskey, { credentials: 'same-origin' });
        page = await fetchDoc(BASE + '/course/view.php?id=' + cid);
        sections = listSections(page.doc);
        if (!sections.has(CFG.targetSection)) throw new Error('não foi possível criar a seção ' + CFG.targetSection);
      }
      const targetEl = sections.get(CFG.targetSection);

      if (srcSectionFd) {
        const dbid = sectionDbId(targetEl);
        if (!dbid) {
          console.warn(tag + ': não identifiquei a seção para renomear (ative o "Modo de edição").');
          problems++;
        } else {
          const url = BASE + '/course/editsection.php?id=' + dbid + '&sr=0';
          const r = await fetchDoc(url);
          const f = r.doc.querySelector('form.mform');
          if (!f) {
            console.error(tag + ': ❌ formulário da seção não encontrado.');
            problems++;
          } else {
            const fd = mergeForm(f, srcSectionFd, SEC_KEEP);
            fd.set('submitbutton', 'Salvar mudanças');
            const res = await postForm(f, fd, url);
            if (res.ok) console.log(tag + ': ✅ nome/descrição da seção atualizados.');
            else { console.error(tag + ': ❌ seção: ' + res.error); problems++; }
          }
        }
      }

      for (const mod of modules) {
        const url = BASE + '/course/modedit.php?add=' + encodeURIComponent(mod.modulename) + '&type=&course=' + cid + '&section=' + CFG.targetSection + '&return=0&sr=0';
        const r = await fetchDoc(url);
        const f = r.doc.querySelector('form.mform');
        if (!f) {
          console.error(tag + ': ❌ formulário de "' + mod.name + '" não encontrado.');
          problems++;
          continue;
        }
        const fd = mergeForm(f, mod.fd, MOD_KEEP);
        fd.set('section', String(CFG.targetSection));
        fd.delete('submitbutton');
        fd.set('submitbutton2', 'Salvar e voltar ao curso');
        const res = await postForm(f, fd, url);
        if (res.ok) console.log(tag + ': ✅ ' + mod.modulename + ' "' + mod.name + '"');
        else { console.error(tag + ': ❌ ' + mod.modulename + ' "' + mod.name + '": ' + res.error); problems++; }
        await sleep(300);
      }
    } catch (err) {
      console.error(tag + ': ❌ ' + err.message);
      problems++;
    }
    if (problems === 0) okCourses++;
    else failed.push(cid);
    if (i < targets.length - 1) await sleep(500);
  }

  const msg = 'Cópia de seção concluída!\n\n✅ Cursos sem erros: ' + okCourses + ' de ' + targets.length
    + (failed.length ? '\n❌ Cursos com problemas: ' + failed.join(', ') + '\n(veja os detalhes no console)' : '');
  console.log('[Seções] ' + msg.replace(/\n+/g, ' | '));
  alert(msg);
})();`;
}

export function generateSectionCopierBookmarklet(courseIds, sourceSection, targetSection, opts) {
  return toBookmarklet(generateSectionCopierConsoleScript(courseIds, sourceSection, targetSection, opts));
}

// ============================================
// COLETOR DE NOTAS
// ============================================

export const COLLECTOR_SCRIPT = `(function() {
  // Moodle Grade Collector - Cacho's Tools
  
  if (document.getElementById('cachos-grade-collector-ui')) {
    alert('O painel do coletor já está aberto!');
    return;
  }

  const result = collectFromTable();
  if (!result) return;
  
  const uiContainer = document.createElement('div');
  uiContainer.id = 'cachos-grade-collector-ui';
  uiContainer.style.position = 'fixed';
  uiContainer.style.top = '20px';
  uiContainer.style.left = '20px';
  uiContainer.style.zIndex = '999999';
  uiContainer.style.display = 'flex';
  uiContainer.style.flexDirection = 'column';
  uiContainer.style.gap = '10px';
  uiContainer.style.background = '#fff';
  uiContainer.style.padding = '15px';
  uiContainer.style.border = '2px solid #007bff';
  uiContainer.style.borderRadius = '8px';
  uiContainer.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
  uiContainer.style.maxWidth = '300px';

  const title = document.createElement('strong');
  title.textContent = '📥 Notas Coletadas!';
  title.style.color = '#333';
  
  const desc = document.createElement('span');
  desc.textContent = 'Foram coletados dados de ' + result.count + ' alunos.';
  desc.style.fontSize = '14px';
  desc.style.color = '#555';
  
  const btn = document.createElement('button');
  btn.textContent = 'Copiar Dados';
  btn.style.background = '#007bff';
  btn.style.color = '#fff';
  btn.style.border = 'none';
  btn.style.padding = '10px 15px';
  btn.style.borderRadius = '5px';
  btn.style.cursor = 'pointer';
  btn.style.fontWeight = 'bold';
  
  const closeBtn = document.createElement('button');
  closeBtn.textContent = 'Fechar';
  closeBtn.style.background = '#ccc';
  closeBtn.style.color = '#333';
  closeBtn.style.border = 'none';
  closeBtn.style.padding = '5px';
  closeBtn.style.borderRadius = '3px';
  closeBtn.style.cursor = 'pointer';
  closeBtn.style.fontSize = '12px';

  uiContainer.appendChild(title);
  uiContainer.appendChild(desc);
  uiContainer.appendChild(btn);
  uiContainer.appendChild(closeBtn);
  document.body.appendChild(uiContainer);

  btn.onclick = () => {
    try {
      const el = document.createElement('textarea');
      el.value = result.json;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      
      btn.textContent = '✅ Copiado com Sucesso!';
      btn.style.background = '#28a745';
      setTimeout(() => uiContainer.remove(), 3000);
    } catch (e) {
      prompt('Copie o texto abaixo manualmente:', result.json);
    }
  };
  
  closeBtn.onclick = () => uiContainer.remove();

  function collectFromTable() {
    const items = [];
    const itemHeaders = document.querySelectorAll('th[data-itemid]');
    itemHeaders.forEach(th => {
      const itemId = th.getAttribute('data-itemid');
      const gradeHeader = th.querySelector('.gradeitemheader');
      if (gradeHeader) {
        items.push({
          id: itemId,
          name: gradeHeader.textContent.trim()
        });
      }
    });

    const uniqueItems = [];
    const seenItems = new Set();
    items.forEach(item => {
      if (!seenItems.has(item.id)) {
        seenItems.add(item.id);
        uniqueItems.push(item);
      }
    });

    const headers = ['Nome / Sobrenome', 'Email', ...uniqueItems.map(i => i.name)];
    
    const data = [];
    const userRows = document.querySelectorAll('tr[data-uid]');
    const processedUids = new Set();

    userRows.forEach(row => {
      const uid = row.getAttribute('data-uid');
      if (processedUids.has(uid)) return;
      processedUids.add(uid);
      
      const rowData = [];
      
      let nameRow = row;
      let usernameEl = nameRow.querySelector('.username');
      if (!usernameEl) {
        const allNameRows = document.querySelectorAll('tr[data-uid="' + uid + '"]');
        allNameRows.forEach(r => {
          if (r.querySelector('.username')) usernameEl = r.querySelector('.username');
        });
      }

      if (usernameEl) {
        const clone = usernameEl.cloneNode(true);
        const initials = clone.querySelector('.userinitials');
        if (initials) initials.remove();
        rowData.push(clone.textContent.trim());
      } else {
        rowData.push('Desconhecido');
      }
      
      let emailText = '-';
      let emailCell = nameRow.querySelector('.useremail');
      if (!emailCell) {
        const allNameRows = document.querySelectorAll('tr[data-uid="' + uid + '"]');
        allNameRows.forEach(r => {
          if (r.querySelector('.useremail')) emailCell = r.querySelector('.useremail');
        });
      }
      
      if (emailCell) {
        const emailDiv = emailCell.querySelector('[data-collapse="content"]') || emailCell.querySelector('div');
        if (emailDiv) {
          let text = emailDiv.textContent.trim();
          if (text.startsWith('...')) text = text.replace('...', '');
          emailText = text;
        } else {
          let clone = emailCell.cloneNode(true);
          const expandBtn = clone.querySelector('[data-hider="expand"]');
          if (expandBtn) expandBtn.remove();
          clone.querySelectorAll('.sr-only, .accesshide, .action-menu, [aria-hidden="true"]').forEach(e => e.remove());
          emailText = clone.textContent.trim().replace(/\\s+/g, ' ');
        }
      }
      rowData.push(emailText);
      
      uniqueItems.forEach(item => {
        let cell = document.getElementById('u' + uid + 'i' + item.id);
        if (!cell) {
          const allNameRows = document.querySelectorAll('tr[data-uid="' + uid + '"]');
          allNameRows.forEach(r => {
            const found = r.querySelector('[data-itemid="' + item.id + '"]');
            if (found) cell = found;
          });
        }
        
        if (cell) {
          const gradeVal = cell.querySelector('.gradevalue');
          if (gradeVal) {
            rowData.push(gradeVal.textContent.trim());
          } else {
            rowData.push('-');
          }
        } else {
          rowData.push('-');
        }
      });
      
      data.push(rowData);
    });

    if (data.length === 0) {
      alert('Nenhum dado de aluno encontrado na página!');
      return null;
    }
    
    return {
      json: JSON.stringify({ headers, data, timestamp: new Date().toISOString() }),
      count: data.length
    };
  }
})();`;

/**
 * Núcleo compartilhado do preenchedor de notas do Moodle.
 * Define fillMoodleFields(gradesMap), que retorna a quantidade de alunos
 * preenchidos (ou null se a página não tiver a Avaliação Rápida ativa).
 * gradesMap: Map<nomeNormalizado, { nota: string, comentario: string }>
 */
const PREENCHEDOR_CORE = `
  function fillMoodleFields(gradesMap) {
    let preenchidos = 0;
    let naoEncontrados = [];

    const userCells = document.querySelectorAll('.username');

    if (userCells.length === 0) {
      alert('Nenhum aluno encontrado na página. A "Avaliação Rápida" está ativada no fim da página?');
      return null;
    }

    userCells.forEach(cell => {
      const row = cell.closest('tr');
      if (!row) return;

      const aTag = cell.querySelector('a');
      let studentName = '';
      if (aTag) {
        const clone = aTag.cloneNode(true);
        const spanInitials = clone.querySelector('.userinitials');
        if (spanInitials) spanInitials.remove();

        studentName = normalizeText(clone.textContent);
      }

      const gradeInput = row.querySelector('input.quickgrade[name^="quickgrade_"]');

      if (gradeInput) {
        const userIdMatch = gradeInput.name.match(/quickgrade_(\\d+)/);
        const userId = userIdMatch ? userIdMatch[1] : null;

        const commentInput = row.querySelector(\`textarea[name="quickgrade_comments_\${userId}"]\`);

        const data = findGradeForStudent(studentName, gradesMap);

        if (data) {
          let finalNota = String(data.nota ?? '');
          let finalComentario = String(data.comentario ?? '');

          const lateDiv = row.querySelector('.latesubmission');
          if (lateDiv && finalNota !== '') {
            const lateText = lateDiv.textContent.trim();
            const dayMatch = lateText.match(/(\\d+)\\s*dia/);
            let atrasoDias = dayMatch ? parseInt(dayMatch[1], 10) : 0;

            if (atrasoDias > 0) {
              let notaNum = parseFloat(finalNota.replace(',', '.'));
              if (!isNaN(notaNum)) {
                const penalty = atrasoDias * 5;
                notaNum = Math.max(0, notaNum - penalty);

                finalNota = notaNum.toString().replace('.', ',');
                const penaltyMsg = \`[Penalidade de atraso: \${lateText} -> Desconto de -\${penalty.toString().replace('.', ',')} pontos]\`;

                if (finalComentario) {
                  finalComentario += \`\\n\${penaltyMsg}\`;
                } else {
                  finalComentario = penaltyMsg;
                }
              }
            }
          }

          if (finalNota !== '') {
            gradeInput.value = finalNota;
          }

          if (commentInput && finalComentario !== '') {
            commentInput.value = finalComentario;
          }

          gradeInput.dispatchEvent(new Event('change', { bubbles: true }));
          if (commentInput) commentInput.dispatchEvent(new Event('change', { bubbles: true }));

          preenchidos++;
        } else {
          naoEncontrados.push(studentName);
        }
      }
    });

    console.log('✅ Alunos preenchidos com sucesso:', preenchidos);
    if (naoEncontrados.length > 0) {
      console.warn('⚠️ Alunos listados na tela, mas não encontrados nas notas:', naoEncontrados);
    }

    setTimeout(() => {
      alert(\`Foram preenchidas as notas de \${preenchidos} alunos!\\n\\nLembre-se de rolar a página até o final e clicar no botão "Salvar todas as avaliações rápidas" do Moodle para gravar definitivamente as notas.\`);
    }, 500);

    return preenchidos;
  }

  function normalizeText(text) {
    if (!text) return '';
    return text
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\\u0300-\\u036f]/g, "");
  }

  function findGradeForStudent(moodleName, gradesMap) {
    if (gradesMap.has(moodleName)) {
      return gradesMap.get(moodleName);
    }

    for (const [csvName, data] of gradesMap.entries()) {
      if (moodleName.includes(csvName) || csvName.includes(moodleName)) {
        return data;
      }
    }

    return null;
  }
`;

export const PREENCHEDOR_SCRIPT_MOODLE = `(function() {
  if (document.getElementById('moodle-auto-grader-btn')) {
    alert('O botão de Carregar CSV já está na tela!');
    return;
  }

  const uiContainer = document.createElement('div');
  uiContainer.style.position = 'fixed';
  uiContainer.style.top = '20px';
  uiContainer.style.left = '20px';
  uiContainer.style.zIndex = '999999';
  uiContainer.style.display = 'flex';
  uiContainer.style.flexDirection = 'column';
  uiContainer.style.gap = '10px';
  uiContainer.style.background = '#fff';
  uiContainer.style.padding = '15px';
  uiContainer.style.border = '2px solid #28a745';
  uiContainer.style.borderRadius = '8px';
  uiContainer.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';

  const title = document.createElement('strong');
  title.textContent = '🤖 Avaliador WEB -> Moodle';
  title.style.color = '#333';
  uiContainer.appendChild(title);

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.csv';
  fileInput.style.display = 'none';
  fileInput.id = 'moodle-csv-upload';

  const btn = document.createElement('button');
  btn.id = 'moodle-auto-grader-btn';
  btn.textContent = 'Carregar Notas CSV';
  btn.style.background = '#28a745';
  btn.style.color = '#fff';
  btn.style.border = 'none';
  btn.style.padding = '10px 15px';
  btn.style.borderRadius = '5px';
  btn.style.cursor = 'pointer';
  btn.style.fontWeight = 'bold';

  btn.onclick = () => fileInput.click();

  uiContainer.appendChild(fileInput);
  uiContainer.appendChild(btn);
  document.body.appendChild(uiContainer);

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const csvText = event.target.result;
      processCSV(csvText);
    };
    reader.readAsText(file, 'UTF-8');
  });

  function processCSV(csvText) {
    const lines = csvText.trim().split('\\n');
    if (lines.length < 2) {
      alert('O CSV parece estar vazio ou inválido.');
      return;
    }

    const gradesMap = new Map();

    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(';');
      if (parts.length >= 3) {
        const nome = normalizeText(parts[0]);
        const nota = parts[1].trim();
        const comentario = parts[2].trim().replace(/,/g, ';');
        gradesMap.set(nome, { nota, comentario });
      }
    }

    const preenchidos = fillMoodleFields(gradesMap);
    if (preenchidos !== null) {
      btn.textContent = \`Sucesso! (\${preenchidos} lançados)\`;
      btn.style.background = '#007bff';
    }
  }
${PREENCHEDOR_CORE}
})();`;

/**
 * Gera um script de console que já contém as notas e preenche o Moodle
 * assim que é colado (sem precisar carregar CSV).
 * @param {{ nome: string, nota: string, comentario: string }[]} rows
 */
export function buildPreenchedorScriptComNotas(rows) {
  const notas = rows.map(r => ({
    nome: r.nome,
    nota: String(r.nota ?? ''),
    comentario: String(r.comentario ?? ''),
  }));
  const notasJson = JSON.stringify(notas, null, 2)
    .replaceAll(String.fromCharCode(0x2028), '\\u2028')
    .replaceAll(String.fromCharCode(0x2029), '\\u2029');

  return `(function() {
  const NOTAS = ${notasJson};
${PREENCHEDOR_CORE}
  const gradesMap = new Map(NOTAS.map(r => [normalizeText(r.nome), r]));
  fillMoodleFields(gradesMap);
})();`;
}
