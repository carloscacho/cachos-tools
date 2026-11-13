/**
 * Funções executadas DENTRO das páginas do Moodle via chrome.scripting.
 *
 * Regras (são serializadas com Function.toString):
 *  - não podem usar nada deste módulo nem de imports, só os argumentos e
 *    globalThis.Cachos (src/injected/lib.js, injetado antes no mundo isolado);
 *  - retornam dados serializáveis; erros esperados vão em { error: '...' }.
 */

/** Coletor de Notas: lê o Relatório do avaliador (grade/report/grader). */
export function collectGrades() {
  const items = [];
  const seenItems = new Set();
  document.querySelectorAll('th[data-itemid]').forEach((th) => {
    const id = th.getAttribute('data-itemid');
    const header = th.querySelector('.gradeitemheader');
    if (header && !seenItems.has(id)) {
      seenItems.add(id);
      items.push({ id, name: header.textContent.trim() });
    }
  });

  const rowsOf = (uid) => document.querySelectorAll('tr[data-uid="' + uid + '"]');
  const findIn = (uid, selector) => {
    let found = null;
    rowsOf(uid).forEach((r) => {
      if (!found) found = r.querySelector(selector);
    });
    return found;
  };

  const headers = ['Nome / Sobrenome', 'Email', ...items.map((i) => i.name)];
  const data = [];
  const processed = new Set();

  document.querySelectorAll('tr[data-uid]').forEach((row) => {
    const uid = row.getAttribute('data-uid');
    if (processed.has(uid)) return;
    processed.add(uid);

    const rowData = [];
    const usernameEl = row.querySelector('.username') || findIn(uid, '.username');
    if (usernameEl) {
      const clone = usernameEl.cloneNode(true);
      clone.querySelectorAll('.userinitials').forEach((x) => x.remove());
      rowData.push(clone.textContent.trim());
    } else {
      rowData.push('Desconhecido');
    }

    let emailText = '-';
    const emailCell = row.querySelector('.useremail') || findIn(uid, '.useremail');
    if (emailCell) {
      const emailDiv = emailCell.querySelector('[data-collapse="content"]') || emailCell.querySelector('div');
      if (emailDiv) {
        emailText = emailDiv.textContent.trim().replace(/^\.\.\./, '');
      } else {
        const clone = emailCell.cloneNode(true);
        clone.querySelectorAll('[data-hider="expand"], .sr-only, .accesshide, .action-menu, [aria-hidden="true"]').forEach((x) => x.remove());
        emailText = clone.textContent.trim().replace(/\s+/g, ' ');
      }
    }
    rowData.push(emailText);

    items.forEach((item) => {
      const cell = document.getElementById('u' + uid + 'i' + item.id) || findIn(uid, '[data-itemid="' + item.id + '"]');
      const value = cell && cell.querySelector('.gradevalue');
      rowData.push(value ? value.textContent.trim() : '-');
    });

    data.push(rowData);
  });

  if (data.length === 0) {
    return { error: 'Nenhum aluno encontrado. Abra o "Relatório do avaliador" (Notas) da disciplina.' };
  }
  const h1 = document.querySelector('.page-header-headings h1, #page-header h1, h1');
  return {
    headers,
    data,
    timestamp: new Date().toISOString(),
    courseName: h1 ? h1.textContent.trim() : '',
    url: location.href,
  };
}

/** Coletor de Seções: número + nome de cada seção da página do curso. */
export function collectSections() {
  const C = globalThis.Cachos;
  if (location.pathname.indexOf('/course/view.php') === -1) {
    return { error: 'Abra a página inicial da disciplina (course/view.php?id=...).' };
  }
  const map = C.listSections(document);
  if (map.size === 0) return { error: 'Nenhuma seção encontrada nesta página.' };
  const sections = Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([number, el]) => ({ number, name: C.sectionNameOf(el, number) }));
  const h1 = document.querySelector('.page-header-headings h1, #page-header h1, h1');
  return {
    courseId: C.currentCourseId(),
    courseName: h1 ? h1.textContent.trim() : '',
    sections,
    savedAt: new Date().toISOString(),
  };
}

/**
 * Preenchedor de Notas: preenche a "Avaliação rápida" da tarefa.
 * rows: [{ nome, nota, comentario }]. Aplica -5 pontos por dia de atraso.
 */
export function fillMoodleGrades(rows) {
  const C = globalThis.Cachos;
  const gradesMap = new Map(rows.map((r) => [C.normalize(r.nome), r]));

  const findGrade = (name) => {
    if (gradesMap.has(name)) return gradesMap.get(name);
    for (const [csvName, data] of gradesMap.entries()) {
      if (csvName && (name.includes(csvName) || csvName.includes(name))) return data;
    }
    return null;
  };

  const userCells = document.querySelectorAll('.username');
  if (userCells.length === 0) {
    return { error: 'Nenhum aluno encontrado. Abra "Ver todos os envios" da tarefa e ative a "Avaliação rápida" no fim da página.' };
  }

  let preenchidos = 0;
  let penalidades = 0;
  let semCampo = 0;
  const naoEncontrados = [];

  userCells.forEach((cell) => {
    const row = cell.closest('tr');
    if (!row) return;

    const aTag = cell.querySelector('a');
    let studentName = '';
    if (aTag) {
      const clone = aTag.cloneNode(true);
      clone.querySelectorAll('.userinitials').forEach((x) => x.remove());
      studentName = C.normalize(clone.textContent);
    }

    const gradeInput = row.querySelector('input.quickgrade[name^="quickgrade_"]');
    if (!gradeInput) {
      semCampo++;
      return;
    }
    const userId = (gradeInput.name.match(/quickgrade_(\d+)/) || [])[1];
    const commentInput = row.querySelector('textarea[name="quickgrade_comments_' + userId + '"]');

    const data = findGrade(studentName);
    if (!data) {
      naoEncontrados.push(studentName);
      return;
    }

    let nota = String(data.nota ?? '');
    let comentario = String(data.comentario ?? '');

    const lateDiv = row.querySelector('.latesubmission');
    if (lateDiv && nota !== '') {
      const lateText = lateDiv.textContent.trim();
      const dayMatch = lateText.match(/(\d+)\s*dia/);
      const dias = dayMatch ? parseInt(dayMatch[1], 10) : 0;
      if (dias > 0) {
        let notaNum = parseFloat(nota.replace(',', '.'));
        if (!isNaN(notaNum)) {
          const penalty = dias * 5;
          notaNum = Math.max(0, notaNum - penalty);
          nota = notaNum.toString().replace('.', ',');
          const msg = '[Penalidade de atraso: ' + lateText + ' -> Desconto de -' + penalty.toString().replace('.', ',') + ' pontos]';
          comentario = comentario ? comentario + '\n' + msg : msg;
          penalidades++;
        }
      }
    }

    if (nota !== '') gradeInput.value = nota;
    if (commentInput && comentario !== '') commentInput.value = comentario;
    gradeInput.dispatchEvent(new Event('change', { bubbles: true }));
    if (commentInput) commentInput.dispatchEvent(new Event('change', { bubbles: true }));
    preenchidos++;
  });

  if (preenchidos === 0 && semCampo > 0) {
    return { error: 'Os campos de nota não estão visíveis. Ative a "Avaliação rápida" no fim da página e tente de novo.' };
  }
  return { preenchidos, penalidades, naoEncontrados };
}

/** Lê o sesskey no mundo da página (MAIN). */
export function getPageSesskey() {
  return (window.M && window.M.cfg && window.M.cfg.sesskey) || '';
}

/**
 * Copiador de Recursos: clona o formulário de edição aberto (modedit.php?update=...)
 * em cada curso de destino.
 */
export async function copyResource(runId, courseIds, section) {
  const C = globalThis.Cachos;
  const r = C.run(runId);
  const BASE = location.origin;

  const sourceForm = document.querySelector('form.mform');
  if (!sourceForm || location.pathname.indexOf('/course/modedit.php') === -1) {
    return { error: 'Abra a página de EDIÇÃO do recurso que deseja copiar (Editar configurações → course/modedit.php?update=...).' };
  }
  const sourceFd = new FormData(sourceForm);
  const modulename = sourceFd.get('modulename');
  if (!modulename) return { error: 'Não foi possível identificar o tipo do recurso (campo "modulename" ausente).' };

  const ignoreKeys = ['course', 'update', 'context', 'sesskey', 'pageurl', 'return', 'sr', 'submitbutton', 'cancel'];
  let ok = 0;
  const failed = [];
  r.log('info', 'Copiando "' + (sourceFd.get('name') || modulename) + '" (' + modulename + ') para ' + courseIds.length + ' curso(s)…');

  for (let i = 0; i < courseIds.length; i++) {
    if (r.cancelled) {
      r.log('warn', 'Cancelado pelo usuário.');
      return { cancelled: true, ok, failed };
    }
    const cid = courseIds[i];
    const tag = '[' + (i + 1) + '/' + courseIds.length + '] Curso ' + cid;
    try {
      const url = BASE + '/course/modedit.php?add=' + encodeURIComponent(modulename) + '&type=&course=' + cid + '&section=' + section + '&return=0&sr=0';
      const { doc } = await C.fetchDoc(url);
      const targetForm = doc.querySelector('form.mform');
      if (!targetForm) throw new Error('formulário não encontrado (sem permissão?)');

      const fd = new FormData(targetForm);
      for (const [key, value] of sourceFd.entries()) {
        if (ignoreKeys.includes(key) || key.includes('itemid')) continue;
        fd.delete(key);
        fd.set(key, value);
      }
      fd.set('add', modulename);
      fd.set('course', cid);
      fd.set('section', String(section));
      fd.delete('update');
      fd.delete('submitbutton');
      fd.append('submitbutton2', 'Salvar e voltar ao curso');

      const resp = await fetch(url, { method: 'POST', body: fd, credentials: 'same-origin', redirect: 'follow' });
      const html = await resp.text();
      const success = /\/course\/view\.php/.test(resp.url) || resp.redirected || !html.includes('mform');
      if (!success) throw new Error('o formulário voltou com erros de validação');
      ok++;
      r.log('ok', tag + ': ✅ copiado', (i + 1) / courseIds.length);
    } catch (err) {
      failed.push(cid);
      r.log('error', tag + ': ❌ ' + err.message, (i + 1) / courseIds.length);
    }
    if (i < courseIds.length - 1) await C.sleep(500);
  }
  return { ok, failed };
}

/** Criador de Aulas: cria uma Página (mod_page) em cada curso. */
export async function createPages(runId, courseIds, section, title, html) {
  const C = globalThis.Cachos;
  const r = C.run(runId);
  const BASE = location.origin;
  let ok = 0;
  const failed = [];

  for (let i = 0; i < courseIds.length; i++) {
    if (r.cancelled) {
      r.log('warn', 'Cancelado pelo usuário.');
      return { cancelled: true, ok, failed };
    }
    const cid = courseIds[i];
    const tag = '[' + (i + 1) + '/' + courseIds.length + '] Curso ' + cid;
    try {
      const url = BASE + '/course/modedit.php?add=page&type=&course=' + cid + '&section=' + section + '&return=0&sr=0';
      const { doc } = await C.fetchDoc(url);
      const form = doc.querySelector('form.mform');
      if (!form) throw new Error('formulário não encontrado (sem permissão?)');

      const fd = new FormData(form);
      fd.set('name', title);
      fd.set('page[text]', html);
      fd.set('display', '5');
      fd.set('submitbutton2', 'Salvar e voltar ao curso');
      fd.delete('submitbutton');
      fd.delete('cancel');

      const resp = await fetch(url, { method: 'POST', body: fd, credentials: 'same-origin', redirect: 'follow' });
      const resHtml = await resp.text();
      const success = /\/course\/view\.php/.test(resp.url) || resp.redirected || !resHtml.includes('mform');
      if (!success) throw new Error('erro de validação ao salvar');
      ok++;
      r.log('ok', tag + ': ✅ página criada', (i + 1) / courseIds.length);
    } catch (err) {
      failed.push(cid);
      r.log('error', tag + ': ❌ ' + err.message, (i + 1) / courseIds.length);
    }
    if (i < courseIds.length - 1) await C.sleep(500);
  }
  return { ok, failed };
}

/**
 * Copiador de Seções: executado na página do curso de ORIGEM.
 * cfg: { courseIds, sourceSection, targetSection, copyName, copyModules }
 */
export async function copySection(runId, cfg, pageSesskey) {
  const C = globalThis.Cachos;
  const r = C.run(runId);
  const BASE = location.origin;

  function isKept(key, keep) {
    return keep.indexOf(key) !== -1 || key.indexOf('itemid') !== -1 || key.indexOf('_qf__') === 0;
  }
  function mergeForm(targetForm, sourceFd, keep) {
    const fd = new FormData(targetForm);
    targetForm.querySelectorAll('input[type="checkbox"][name]').forEach((cb) => {
      if (!isKept(cb.name, keep) && !sourceFd.has(cb.name)) fd.delete(cb.name);
    });
    const seen = new Set();
    for (const [key, value] of sourceFd.entries()) {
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

  const srcCourseId = C.currentCourseId();
  if (location.pathname.indexOf('/course/view.php') === -1 || !srcCourseId) {
    return { error: 'Abra a página inicial do curso de ORIGEM (course/view.php?id=...).' };
  }
  const sesskey = pageSesskey || C.findSesskey();
  const srcEl = C.listSections(document).get(cfg.sourceSection);
  if (!srcEl) return { error: 'A seção ' + cfg.sourceSection + ' não foi encontrada nesta página.' };

  const srcName = C.sectionNameOf(srcEl, cfg.sourceSection);
  const targets = cfg.courseIds.map(String).filter((id) => id !== String(srcCourseId));
  if (targets.length === 0) return { error: 'Nenhum curso de destino (o curso atual é ignorado).' };
  r.log('info', 'Origem: seção ' + cfg.sourceSection + ' "' + srcName + '" → seção ' + cfg.targetSection + ' de ' + targets.length + ' curso(s).');

  let srcSectionFd = null;
  if (cfg.copyName) {
    const srcDbId = C.sectionDbId(srcEl);
    if (srcDbId) {
      const { doc } = await C.fetchDoc(BASE + '/course/editsection.php?id=' + srcDbId + '&sr=0');
      const f = doc.querySelector('form.mform');
      if (f) srcSectionFd = new FormData(f);
    }
    if (!srcSectionFd) r.log('warn', 'Não consegui ler nome/descrição da seção de origem. Ative o "Modo de edição" e rode de novo para copiar o nome. Seguindo só com os recursos.');
  }

  const modules = [];
  if (cfg.copyModules) {
    for (const li of srcEl.querySelectorAll('li.activity[id^="module-"]')) {
      if (li.closest(C.SECTION_SELECTOR) !== srcEl) continue;
      if (/\bmodtype_subsection\b/.test(li.className)) continue;
      const cmid = (li.id.match(/^module-(\d+)$/) || [])[1];
      if (!cmid) continue;
      const { doc } = await C.fetchDoc(BASE + '/course/modedit.php?update=' + cmid + '&return=0&sr=0');
      const f = doc.querySelector('form.mform');
      if (!f) {
        r.log('warn', 'Não consegui abrir o recurso ' + cmid + ' para edição. Pulando.');
        continue;
      }
      const fd = new FormData(f);
      const modulename = fd.get('modulename');
      if (!modulename) continue;
      modules.push({ cmid, modulename: String(modulename), name: String(fd.get('name') || modulename), fd });
    }
    r.log('info', modules.length + ' recurso(s) lido(s): ' + modules.map((m) => m.name).join(', '));
  }

  const MOD_KEEP = ['course', 'coursemodule', 'section', 'module', 'modulename', 'instance', 'add', 'update', 'return', 'sr', 'sesskey', 'context', 'pageurl', 'submitbutton', 'submitbutton2', 'cancel', 'groupingid', 'gradecat', 'availabilityconditionsjson'];
  const SEC_KEEP = ['id', 'sr', 'sesskey', 'submitbutton', 'cancel', 'availabilityconditionsjson'];
  let okCourses = 0;
  const failed = [];

  for (let i = 0; i < targets.length; i++) {
    if (r.cancelled) {
      r.log('warn', 'Cancelado pelo usuário.');
      return { cancelled: true, ok: okCourses, failed, total: targets.length };
    }
    const cid = targets[i];
    const tag = '[' + (i + 1) + '/' + targets.length + '] Curso ' + cid;
    let problems = 0;
    try {
      let page = await C.fetchDoc(BASE + '/course/view.php?id=' + cid);
      let sections = C.listSections(page.doc);
      if (sections.size === 0) throw new Error('não consegui ler as seções (sem acesso?)');

      if (!sections.has(cfg.targetSection)) {
        const max = Math.max.apply(null, Array.from(sections.keys()));
        const missing = cfg.targetSection - max;
        if (missing <= 0 || !sesskey) throw new Error('a seção ' + cfg.targetSection + ' não existe e não consegui criá-la');
        r.log('info', tag + ': criando ' + missing + ' seção(ões) no fim do curso…');
        await fetch(BASE + '/course/changenumsections.php?courseid=' + cid + '&insertsection=0&numsections=' + missing + '&sectionreturn=0&sesskey=' + sesskey, { credentials: 'same-origin' });
        page = await C.fetchDoc(BASE + '/course/view.php?id=' + cid);
        sections = C.listSections(page.doc);
        if (!sections.has(cfg.targetSection)) throw new Error('não foi possível criar a seção ' + cfg.targetSection);
      }
      const targetEl = sections.get(cfg.targetSection);

      if (srcSectionFd) {
        const dbid = C.sectionDbId(targetEl);
        if (!dbid) {
          r.log('warn', tag + ': não identifiquei a seção para renomear (ative o "Modo de edição").');
          problems++;
        } else {
          const url = BASE + '/course/editsection.php?id=' + dbid + '&sr=0';
          const { doc } = await C.fetchDoc(url);
          const f = doc.querySelector('form.mform');
          if (!f) {
            r.log('error', tag + ': ❌ formulário da seção não encontrado.');
            problems++;
          } else {
            const fd = mergeForm(f, srcSectionFd, SEC_KEEP);
            fd.set('submitbutton', 'Salvar mudanças');
            const res = await postForm(f, fd, url);
            if (res.ok) r.log('ok', tag + ': ✅ nome/descrição da seção atualizados.');
            else { r.log('error', tag + ': ❌ seção: ' + res.error); problems++; }
          }
        }
      }

      for (const mod of modules) {
        if (r.cancelled) break;
        const url = BASE + '/course/modedit.php?add=' + encodeURIComponent(mod.modulename) + '&type=&course=' + cid + '&section=' + cfg.targetSection + '&return=0&sr=0';
        const { doc } = await C.fetchDoc(url);
        const f = doc.querySelector('form.mform');
        if (!f) {
          r.log('error', tag + ': ❌ formulário de "' + mod.name + '" não encontrado.');
          problems++;
          continue;
        }
        const fd = mergeForm(f, mod.fd, MOD_KEEP);
        fd.set('section', String(cfg.targetSection));
        fd.delete('submitbutton');
        fd.set('submitbutton2', 'Salvar e voltar ao curso');
        const res = await postForm(f, fd, url);
        if (res.ok) r.log('ok', tag + ': ✅ ' + mod.modulename + ' "' + mod.name + '"');
        else { r.log('error', tag + ': ❌ ' + mod.modulename + ' "' + mod.name + '": ' + res.error); problems++; }
        await C.sleep(300);
      }
    } catch (err) {
      r.log('error', tag + ': ❌ ' + err.message);
      problems++;
    }
    if (problems === 0) okCourses++;
    else failed.push(cid);
    r.progress((i + 1) / targets.length);
    if (i < targets.length - 1) await C.sleep(500);
  }

  return { ok: okCourses, failed, total: targets.length };
}
