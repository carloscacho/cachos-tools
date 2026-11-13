/**
 * Funções executadas DENTRO das páginas do Sistema Acadêmico via chrome.scripting.
 * Mesmas regras de src/injected/moodle.js: autocontidas, usam só os argumentos
 * e globalThis.Cachos (exceto fillProposta, que roda no mundo da página).
 */

/** Coletor de Plano: lê a tabela "DETALHAMENTO DA PROPOSTA DE TRABALHO". */
export function readPlano() {
  const th = Array.from(document.querySelectorAll('th'))
    .find((el) => el.textContent.includes('DETALHAMENTO DA PROPOSTA DE TRABALHO'));
  if (!th) return { error: 'Tabela "DETALHAMENTO DA PROPOSTA DE TRABALHO" não encontrada. Abra o Plano de Ensino da disciplina.' };

  const nextTr = th.closest('tr') && th.closest('tr').nextElementSibling;
  const inner = nextTr && nextTr.querySelector('table');
  if (!inner) return { error: 'Não encontrei a tabela interna de conteúdos do plano.' };

  const clean = (td) => td.textContent.trim().replace(/\s*\r?\n\s*/g, ' ').replace(/\s+/g, ' ').replace(/;/g, ',');
  const rows = [];
  inner.querySelectorAll('tbody tr').forEach((tr) => {
    const cols = Array.from(tr.querySelectorAll('td')).map(clean);
    if (cols.length < 5) return;
    rows.push({
      mes: cols[0] || '',
      periodo: cols[1] || '',
      numAulas: parseInt(cols[2] || '0', 10) || 0,
      observacoes: cols[3] || '',
      conteudo: cols[4] || '',
      metodologia: cols[5] || '',
    });
  });
  if (rows.length === 0) return { error: 'Nenhuma linha de conteúdo encontrada na tabela do plano.' };

  const h = document.querySelector('h1, h2, .page-title');
  return { rows, title: h ? h.textContent.trim() : '', url: location.href, savedAt: new Date().toISOString() };
}

/** Preenchedor de Proposta: lê as semanas da tabela #tabelaLote da página. */
export function readTabelaLote() {
  const tabela = document.getElementById('tabelaLote');
  if (!tabela) return { error: 'Tabela #tabelaLote não encontrada. Abra a página de Proposta de Trabalho.' };

  const semanas = [];
  tabela.querySelectorAll('tbody tr').forEach((row) => {
    const mesTd = row.querySelector('.mes-static');
    const mes = mesTd ? mesTd.textContent.trim() : '';
    let inicio = '';
    let fim = '';
    let numAulas = 0;
    row.querySelectorAll('input[type="number"]').forEach((input) => {
      const name = input.getAttribute('name') || '';
      if (name.includes('[inicio]')) inicio = input.value || '';
      else if (name.includes('[fim]')) fim = input.value || '';
      else if (name.includes('[total_aulas]')) numAulas = parseInt(input.value || '0', 10) || 0;
    });
    if (mes || inicio || fim) semanas.push({ mes, inicio, fim, numAulas });
  });
  if (semanas.length === 0) return { error: 'Não consegui extrair as semanas da tabela #tabelaLote.' };
  return { semanas };
}

/**
 * Preenchedor de Diário: distribui o conteúdo do plano pelas aulas do diário.
 * plano: [{ numAulas, conteudo }]
 */
export async function fillDiario(runId, plano, autoSave) {
  const C = globalThis.Cachos;
  const r = C.run(runId);

  const tabelas = document.querySelectorAll('table');
  const tabela = Array.from(tabelas).find((t) => t.querySelector('a.edit_conteudo')) || tabelas[1];
  const editButtons = tabela ? Array.from(tabela.querySelectorAll('a.edit_conteudo')) : [];
  if (editButtons.length === 0) return { error: 'Nenhum botão de editar conteúdo encontrado. Abra a página de Aulas do diário.' };

  const aulas = [];
  for (const item of plano) {
    for (let j = 0; j < item.numAulas && aulas.length < editButtons.length; j++) {
      aulas.push({ btn: editButtons[aulas.length], txt: item.conteudo });
    }
  }
  r.log('info', aulas.length + ' aula(s) para preencher (' + editButtons.length + ' no diário).');

  let sucessos = 0;
  let falhas = 0;
  for (let i = 0; i < aulas.length; i++) {
    if (r.cancelled) {
      r.log('warn', 'Cancelado pelo usuário.');
      return { cancelled: true, sucessos, falhas, total: aulas.length };
    }
    const aula = aulas[i];
    const td = document.getElementById('conteudo_' + aula.btn.id);
    if (!td) { falhas++; r.log('error', 'Aula ' + (i + 1) + ': célula de conteúdo não encontrada.'); continue; }

    if (!td.querySelector('textarea')) aula.btn.click();
    let textarea = null;
    for (let w = 0; w < 40 && !textarea; w++) {
      textarea = td.querySelector('textarea');
      if (!textarea) await C.sleep(50);
    }
    if (!textarea) { falhas++; r.log('error', 'Aula ' + (i + 1) + ': o campo de texto não abriu.'); continue; }

    C.setNativeValue(textarea, aula.txt);

    if (autoSave) {
      let btnSalvar = null;
      for (let w = 0; w < 20 && !btnSalvar; w++) {
        btnSalvar = td.querySelector('.salvar_conteudo');
        if (!btnSalvar) await C.sleep(50);
      }
      if (btnSalvar) {
        textarea.focus();
        await C.sleep(30);
        btnSalvar.click();
        let saved = false;
        for (let w = 0; w < 60; w++) {
          if (!td.querySelector('textarea')) { saved = true; break; }
          await C.sleep(50);
        }
        if (saved) sucessos++;
        else { falhas++; r.log('error', 'Aula ' + (i + 1) + ': não confirmou o salvamento.'); }
      } else {
        sucessos++;
      }
    } else {
      sucessos++;
    }
    r.progress((i + 1) / aulas.length);
    if (i < aulas.length - 1) await C.sleep(150);
  }
  return { sucessos, falhas, total: aulas.length };
}

/**
 * Preenchedor de Notas (Acadêmico), várias colunas.
 * O professor clica no campo de nota onde começa a primeira coluna. Depois:
 *  - mode 'auto': as colunas seguintes vão para os próximos campos de nota da tabela;
 *  - mode 'ask':  a faixa pede um clique para cada coluna (com opção de pular).
 * Cada aluno é encontrado pelo nome. As notas são gravadas com vírgula decimal.
 * columns: [{ label, grades: { [nome]: nota } }]
 */
export function pickColumnsAndFillGrades(columns, mode) {
  const C = globalThis.Cachos;
  const norm = (s) => C.normalize(s).replace(/\s+/g, ' ');
  const INPUT = 'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])';
  const cols = columns.map((c) => ({
    label: c.label,
    entries: Object.entries(c.grades)
      .map(([k, v]) => [norm(k), String(v).trim().replace('.', ',')])
      .filter(([k]) => k),
  }));

  function headerFor(table, colIndex) {
    const rows = table.tHead ? Array.from(table.tHead.rows) : Array.from(table.rows).filter((r) => r.querySelector('th'));
    const row = rows[rows.length - 1];
    if (!row) return 'coluna ' + (colIndex + 1);
    let pos = 0;
    for (const cell of row.cells) {
      pos += cell.colSpan || 1;
      if (pos > colIndex) return cell.textContent.replace(/\s+/g, ' ').trim() || 'coluna ' + (colIndex + 1);
    }
    return 'coluna ' + (colIndex + 1);
  }

  function fillColumn(table, colIndex, col) {
    let preenchidos = 0;
    const semNota = [];
    table.querySelectorAll('tbody tr').forEach((row) => {
      const nameCell = row.cells[1];
      const cell = row.cells[colIndex];
      const target = cell && cell.querySelector(INPUT);
      if (!nameCell || !target) return;
      const nome = norm(nameCell.textContent);
      if (!nome) return;
      const hit = col.entries.find(([k]) => nome.includes(k) || k.includes(nome));
      if (!hit) { semNota.push(nameCell.textContent.trim()); return; }
      C.setNativeValue(target, hit[1]);
      target.style.backgroundColor = '#dcfce7';
      preenchidos++;
    });
    return { label: col.label, coluna: headerFor(table, colIndex), preenchidos, semNota };
  }

  return new Promise((resolve) => {
    document.getElementById('cachos-pick-banner')?.remove();
    document.getElementById('cachos-pick-style')?.remove();

    const style = document.createElement('style');
    style.id = 'cachos-pick-style';
    style.textContent = 'table td input:not([type="hidden"]):not([type="checkbox"]):hover{outline:3px solid #f59e0b!important;cursor:crosshair!important}';
    document.head.appendChild(style);

    const btnCss = 'border:0;border-radius:6px;padding:6px 12px;font-weight:700;cursor:pointer;';
    const banner = document.createElement('div');
    banner.id = 'cachos-pick-banner';
    banner.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#312e81;color:#fff;padding:12px 16px;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.35);font:600 14px/1.4 system-ui,sans-serif;display:flex;gap:10px;align-items:center;max-width:92vw';
    const msg = document.createElement('span');
    const skip = document.createElement('button');
    skip.textContent = 'Pular coluna';
    skip.style.cssText = btnCss + 'background:#c7d2fe;color:#312e81';
    const cancel = document.createElement('button');
    cancel.textContent = 'Parar';
    cancel.style.cssText = btnCss + 'background:#fff;color:#312e81';
    banner.append(msg, skip, cancel);
    document.body.appendChild(banner);

    const results = [];
    let step = 0;

    function prompt(error) {
      const col = cols[step];
      const pos = '(' + (step + 1) + '/' + cols.length + ')';
      banner.style.background = error ? '#b91c1c' : '#312e81';
      if (error) {
        msg.textContent = 'Clique diretamente em um CAMPO DE NOTA (caixa de texto). ' + pos;
      } else if (step === 0) {
        msg.textContent = "Cacho's Tools: clique no campo de nota onde vai \"" + col.label + '" ' + pos +
          (mode === 'auto' && cols.length > 1 ? ' — as demais colunas seguem nos próximos campos.' : '.');
      } else {
        msg.textContent = 'Agora clique no campo de nota onde vai "' + col.label + '" ' + pos + '.';
      }
      skip.style.display = mode === 'ask' ? '' : 'none';
    }

    function cleanup() {
      banner.remove();
      style.remove();
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
    }
    function finish(cancelled) {
      cleanup();
      const pendentes = cols.slice(results.length).map((c) => c.label);
      resolve({ colunas: results, pendentes, cancelled: !!cancelled && pendentes.length > 0 });
    }
    function next() {
      step++;
      if (step >= cols.length) finish(false);
      else prompt();
    }
    function onKey(e) {
      if (e.key === 'Escape') finish(true);
    }
    skip.addEventListener('click', (e) => {
      e.stopPropagation();
      results.push({ label: cols[step].label, pulada: true, preenchidos: 0, semNota: [] });
      next();
    });
    cancel.addEventListener('click', (e) => {
      e.stopPropagation();
      finish(true);
    });

    function onClick(e) {
      if (banner.contains(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      const input = e.target.closest(INPUT);
      const td = input && input.closest('td');
      const table = td && td.closest('table');
      if (!table) return prompt(true);

      if (mode === 'auto' && step === 0) {
        // Campos de nota da linha clicada, a partir da coluna clicada.
        const inputCols = Array.from(td.parentElement.cells)
          .filter((c) => c.cellIndex >= td.cellIndex && c.querySelector(INPUT))
          .map((c) => c.cellIndex);
        cols.forEach((col, i) => {
          if (inputCols[i] === undefined) results.push({ label: col.label, pulada: true, motivo: 'sem campo de nota disponível', preenchidos: 0, semNota: [] });
          else results.push(fillColumn(table, inputCols[i], col));
        });
        finish(false);
        return;
      }

      results.push(fillColumn(table, td.cellIndex, cols[step]));
      next();
    }

    prompt();
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
  });
}

/**
 * Preenchedor de Avaliações: cadastra as avaliações da turma aberta
 * (URL /diario/XXXX/avaliacoes) via POST, como o formulário do sistema faz.
 */
export async function addAvaliacoes(runId, avaliacoes) {
  const C = globalThis.Cachos;
  const r = C.run(runId);

  const m = location.pathname.match(/diario\/(\d+)/);
  if (!m) return { error: 'Abra a página de avaliações do diário (…/diario/XXXXX/avaliacoes).' };
  const classeId = m[1];
  const lista = avaliacoes.filter((a) => String(a.classe_id) === classeId);
  if (lista.length === 0) return { error: 'Nenhuma avaliação gerada para esta turma (classe_id ' + classeId + ').' };

  const url = new URL('/administrativo/Avaliacoes/adicionar', location.origin).href;
  let ok = 0;
  const erros = [];
  for (let i = 0; i < lista.length; i++) {
    if (r.cancelled) {
      r.log('warn', 'Cancelado pelo usuário.');
      return { cancelled: true, ok, erros, classeId, total: lista.length };
    }
    const av = lista[i];
    const tag = '[' + (i + 1) + '/' + lista.length + '] ' + av.descricao + ' (' + av.data_avaliacao + ')';
    try {
      const fd = new FormData();
      fd.append('_method', 'POST');
      fd.append('data[Avaliacao][classe_id]', classeId);
      fd.append('data[Avaliacao][descricao]', av.descricao);
      fd.append('data[Avaliacao][etapa_avaliacao_id]', av.etapa_avaliacao_id);
      fd.append('data[Avaliacao][tipo_avaliacao_id]', av.tipo_avaliacao_id);
      fd.append('data[Avaliacao][tipo_avaliacao_observacao]', '');
      fd.append('data[Avaliacao][data_avaliacao]', av.data_avaliacao);
      fd.append('data[Avaliacao][valor]', av.valor);
      fd.append('data[Avaliacao][metodo_calculo]', av.metodo_calculo);
      fd.append('data[Avaliacao][peso]', av.peso || '');
      const resp = await fetch(url, { method: 'POST', credentials: 'same-origin', body: fd });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      ok++;
      r.log('ok', tag + ': ✅', (i + 1) / lista.length);
    } catch (err) {
      erros.push(av.descricao + ': ' + err.message);
      r.log('error', tag + ': ❌ ' + err.message, (i + 1) / lista.length);
    }
    if (i < lista.length - 1) await C.sleep(800);
  }
  return { ok, erros, classeId, total: lista.length };
}

/**
 * Preenchedor de Proposta: preenche Conteúdo / Técnica / Recurso de cada linha
 * da #tabelaLote. Roda no MUNDO DA PÁGINA (precisa do jQuery + Chosen do site).
 * propostas: [{ conteudos: string[], tecnicas: string[], recursos: string[] }]
 */
export function fillProposta(propostas) {
  const $ = window.jQuery;
  if (!$ || !$.fn || !$.fn.chosen) return { error: 'jQuery/Chosen não encontrado. Abra a página de Proposta de Trabalho.' };
  if (!document.getElementById('tabelaLote')) return { error: 'Tabela #tabelaLote não encontrada nesta página.' };

  function selectByValue(select, ids) {
    for (const opt of select.options) opt.selected = false;
    ids.forEach((id) => {
      const idStr = String(id);
      for (const opt of select.options) {
        if (opt.value === idStr) { opt.selected = true; break; }
      }
    });
  }

  let sucessos = 0;
  let falhas = 0;
  let semLinha = 0;
  for (let i = 0; i < propostas.length; i++) {
    const p = propostas[i];
    const selConteudo = document.getElementById('Proposta' + i + 'Conteudo');
    if (!selConteudo) { semLinha++; continue; }
    try {
      if (p.conteudos && p.conteudos.length > 0) {
        for (const opt of selConteudo.options) opt.selected = false;
        p.conteudos.forEach((texto) => {
          let found = false;
          for (const opt of selConteudo.options) {
            if (opt.value === texto || opt.textContent.trim() === texto) { opt.selected = true; found = true; break; }
          }
          if (!found) {
            const opt = document.createElement('option');
            opt.value = texto;
            opt.textContent = texto;
            opt.selected = true;
            selConteudo.appendChild(opt);
          }
        });
        $(selConteudo).trigger('chosen:updated');
      }

      const selTecnica = document.getElementById('Proposta' + i + 'TecnicaEnsino');
      if (selTecnica && p.tecnicas && p.tecnicas.length > 0) {
        selectByValue(selTecnica, p.tecnicas);
        $(selTecnica).trigger('chosen:updated');
      }

      const selRecurso = document.getElementById('Proposta' + i + 'RecursoEnsino');
      if (selRecurso && p.recursos && p.recursos.length > 0) {
        selectByValue(selRecurso, p.recursos);
        $(selRecurso).trigger('chosen:updated');
      }
      sucessos++;
    } catch (err) {
      falhas++;
    }
  }
  return { sucessos, falhas, semLinha };
}
