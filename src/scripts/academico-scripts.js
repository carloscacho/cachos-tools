export function generateDiarioBookmarkletUrl(planData, autoSave) {
  const script = generateDiarioScript(planData, autoSave);
  return 'javascript:' + encodeURIComponent(script);
}

export function generateDiarioScript(planData, autoSave) {
  return `/**
 * Script de Preenchimento Automático de Diário
 * 
 * IMPORTANTE: Este sistema detecta DevTools aberto e bloqueia saves com 403.
 * Use o bookmarklet (arraste o botão para a barra de favoritos) para executar
 * o script sem abrir o console.
 */
(async function() {
  const plano = ${JSON.stringify(planData, null, 2)};
  const AUTO_SAVE = ${autoSave};
  const DELAY = 150;

  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  
  // Setter nativo para que jQuery reconheça a mudança de valor
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype, 'value'
  ).set;

  function setVal(textarea, value) {
    textarea.focus();
    setter.call(textarea, value);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.dispatchEvent(new Event('change', { bubbles: true }));
    textarea.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
  }

  const tabelas = document.querySelectorAll('table');
  if (tabelas.length < 2) {
    alert('Tabela de diário não encontrada.');
    return;
  }

  const tabelaDiario = tabelas[1];
  const editButtons = Array.from(tabelaDiario.querySelectorAll('a.edit_conteudo'));

  if (editButtons.length === 0) {
    alert('Nenhum botão de editar encontrado.');
    return;
  }

  // Mapeia aulas
  const aulas = [];
  let aulaIndex = 0;
  for (const item of plano) {
    for (let j = 0; j < item.numAulas; j++) {
      if (aulaIndex < editButtons.length) {
        aulas.push({ btn: editButtons[aulaIndex], txt: item.conteudo });
        aulaIndex++;
      }
    }
  }

  let sucessos = 0, falhas = 0;

  for (let i = 0; i < aulas.length; i++) {
    const aula = aulas[i];
    const id = aula.btn.id;
    const td = document.getElementById('conteudo_' + id);
    if (!td) { falhas++; continue; }

    // Abre edição
    if (!td.querySelector('textarea')) { aula.btn.click(); }

    // Aguarda textarea (max 2s)
    let textarea = null;
    for (let w = 0; w < 40; w++) {
      textarea = td.querySelector('textarea');
      if (textarea) break;
      await sleep(50);
    }
    if (!textarea) { falhas++; continue; }

    // Preenche
    setVal(textarea, aula.txt);

    // Salva
    if (AUTO_SAVE) {
      let btnSalvar = null;
      for (let w = 0; w < 20; w++) {
        btnSalvar = td.querySelector('.salvar_conteudo');
        if (btnSalvar) break;
        await sleep(50);
      }
      if (btnSalvar) {
        textarea.focus();
        await sleep(30);
        btnSalvar.click();

        let saved = false;
        for (let w = 0; w < 60; w++) {
          if (!td.querySelector('textarea')) { saved = true; break; }
          await sleep(50);
        }
        if (saved) { sucessos++; } else { falhas++; }
      } else {
        sucessos++;
      }
    } else {
      sucessos++;
    }

    if (i < aulas.length - 1) { await sleep(DELAY); }
  }

  alert(
    'Preenchimento finalizado!\\n\\n' +
    'Sucesso: ' + sucessos +
    (falhas > 0 ? '\\nFalhas: ' + falhas : '') +
    (AUTO_SAVE ? '' : '\\n\\nLembre-se de salvar manualmente cada aula.')
  );
})();`;
}

export function generatePreenchimentoNotasScript(gradesData) {
  return `/**
 * Script de Preenchimento Automático de Notas
 * Copie este código e cole no console (F12) do sistema acadêmico.
 */
(function() {
  const notas = ${JSON.stringify(gradesData)};
  
  // Normalizar strings para comparação
  const normalize = (str) => {
    return str.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toUpperCase().trim();
  };

  // Prepara dados normalizados
  const notasNormalizadas = {};
  for(let key in notas) {
    notasNormalizadas[normalize(key)] = notas[key];
  }

  // Ignorar a primeira tabela
  const tabelas = document.querySelectorAll('table');
  if (tabelas.length < 2) {
    alert('Tabela de notas não encontrada!');
    return;
  }
  
  const tabelaNotas = tabelas[1];

  // Adiciona overlay interativo para selecionar a coluna
  const overlay = document.createElement('div');
  overlay.style.position = 'fixed';
  overlay.style.top = '0';
  overlay.style.left = '0';
  overlay.style.width = '100vw';
  overlay.style.height = '100vh';
  overlay.style.backgroundColor = 'rgba(0,0,0,0.5)';
  overlay.style.zIndex = '99999';
  overlay.style.display = 'flex';
  overlay.style.justifyContent = 'center';
  overlay.style.alignItems = 'center';
  overlay.style.flexDirection = 'column';
  overlay.style.color = 'white';
  
  const msg = document.createElement('h1');
  msg.innerText = 'Modo de Preenchimento Ativo';
  msg.style.fontSize = '32px';
  msg.style.marginBottom = '20px';
  msg.style.textShadow = '2px 2px 4px #000';
  
  const subMsg = document.createElement('p');
  subMsg.innerText = 'Clique CABEÇALHO DA COLUNA (ex: Atividades EAD) que você deseja preencher.';
  subMsg.style.fontSize = '20px';
  subMsg.style.backgroundColor = '#d32f2f';
  subMsg.style.padding = '10px 20px';
  subMsg.style.borderRadius = '8px';
  subMsg.style.pointerEvents = 'none'; // So clicks pass through to the background when we close
  
  const btnCancel = document.createElement('button');
  btnCancel.innerText = 'Cancelar';
  btnCancel.style.marginTop = '20px';
  btnCancel.style.padding = '10px 20px';
  btnCancel.style.fontSize = '16px';
  btnCancel.style.cursor = 'pointer';
  btnCancel.onclick = () => {
    document.body.removeChild(overlay);
    document.removeEventListener('click', clickHandler, true);
  };
  
  overlay.appendChild(msg);
  overlay.appendChild(subMsg);
  overlay.appendChild(btnCancel);
  document.body.appendChild(overlay);

  // Manipulador de clique para pegar o índice da coluna
  const clickHandler = (e) => {
    const th = e.target.closest('th') || e.target.closest('td');
    
    // Check if the click happened on our cancel button
    if (e.target === btnCancel) return;
    
    e.preventDefault();
    e.stopPropagation();

    if (!th) {
      alert('Por favor, clique diretamente em uma célula de cabeçalho da tabela.');
      return;
    }

    const targetInput = e.target.closest('input[type="text"]') || e.target.closest('input[type="number"]');
    
    let targetColIndex = -1;
    if (targetInput) {
       const td = targetInput.closest('td');
       if (td) targetColIndex = td.cellIndex;
    } else if (th) {
       alert('Dica: clique em um CAMPO DE NOTA vazio da coluna que deseja preencher!');
       return;
    }

    if (targetColIndex === -1) {
       alert('Não foi possível determinar a coluna. Clique no campo de nota.');
       return;
    }

    document.body.removeChild(overlay);
    document.removeEventListener('click', clickHandler, true);
    
    let preenchidos = 0;
    const rows = tabelaNotas.querySelectorAll('tbody tr');
    
    rows.forEach(row => {
      // Normalmente o nome está na segunda coluna (index 1)
      const celulaNome = row.cells[1];
      if (!celulaNome) return;
      
      const nomeAluno = celulaNome.textContent;
      const nomeLimpo = normalize(nomeAluno);
      
      let notaEncontrada = null;
      for (let key in notasNormalizadas) {
        if (nomeLimpo.includes(key) || key.includes(nomeLimpo)) {
          notaEncontrada = notasNormalizadas[key];
          break;
        }
      }
      
      if (notaEncontrada !== null) {
        const celulaAlvo = row.cells[targetColIndex];
        if (celulaAlvo) {
          const input = celulaAlvo.querySelector('input');
          if (input) {
            input.value = notaEncontrada;
            // Disparar eventos para o sistema acadêmico salvar/recalcular
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            input.dispatchEvent(new Event('blur', { bubbles: true }));
            preenchidos++;
          }
        }
      }
    });

    alert('Preenchimento concluído! ' + preenchidos + ' notas inseridas.');
  };

  // Modifica a mensagem para deixar claro onde clicar
  subMsg.innerText = 'Clique em QUALQUER CAMPO DE NOTA VAZIO da coluna que você deseja preencher.';
  
  // Ativa o ouvinte de cliques capturando a fase
  document.addEventListener('click', clickHandler, true);
  
})();`;
}

export function generatePreenchimentoAvaliacoesBookmarkletUrl(avaliacoes) {
  const script = generatePreenchimentoAvaliacoesScript(avaliacoes);
  return 'javascript:' + encodeURIComponent(script);
}

export function generatePreenchimentoAvaliacoesScript(avaliacoes) {
  return `/**
 * Script de Preenchimento Automático de Avaliações
 * Executa na página de avaliações do sistema acadêmico.
 * NÃO use o console (F12) — use o bookmarklet (favoritos).
 */
(async function() {
  const AVALIACOES = ${JSON.stringify(avaliacoes)};
  const DELAY = 800;

  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  // Extrai classe_id da URL atual
  const urlMatch = window.location.pathname.match(/diario\\/(\\d+)/);
  if (!urlMatch) {
    alert('Erro: Não foi possível extrair o classe_id da URL.\\nCertifique-se de estar na página de avaliações do diário (ex: /diario/XXXXX/avaliacoes).');
    return;
  }
  const classeId = urlMatch[1];

  // Filtra avaliações para esta turma
  const avaliacoesTurma = AVALIACOES.filter(a => String(a.classe_id) === classeId);

  if (avaliacoesTurma.length === 0) {
    alert('Nenhuma avaliação encontrada no CSV para esta turma (classe_id: ' + classeId + ').');
    return;
  }

  // Cria overlay de progresso
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,0.7);z-index:99999;display:flex;justify-content:center;align-items:center;flex-direction:column;color:white;font-family:Arial,sans-serif;';

  const title = document.createElement('h1');
  title.innerText = 'Cadastrando Avaliações...';
  title.style.cssText = 'font-size:28px;margin-bottom:16px;text-shadow:2px 2px 4px #000;';

  const progress = document.createElement('p');
  progress.style.cssText = 'font-size:20px;background:#1565C0;padding:12px 24px;border-radius:8px;margin-bottom:12px;';
  progress.innerText = 'Preparando...';

  const detail = document.createElement('p');
  detail.style.cssText = 'font-size:14px;opacity:0.8;max-width:500px;text-align:center;';

  const btnCancel = document.createElement('button');
  btnCancel.innerText = 'Cancelar';
  btnCancel.style.cssText = 'margin-top:20px;padding:10px 24px;font-size:14px;cursor:pointer;background:#d32f2f;color:white;border:none;border-radius:6px;';
  let cancelled = false;
  btnCancel.onclick = () => { cancelled = true; };

  overlay.appendChild(title);
  overlay.appendChild(progress);
  overlay.appendChild(detail);
  overlay.appendChild(btnCancel);
  document.body.appendChild(overlay);

  let sucessos = 0;
  let falhas = 0;
  const erros = [];

  for (let i = 0; i < avaliacoesTurma.length; i++) {
    if (cancelled) {
      detail.innerText = 'Cancelado pelo usuário.';
      break;
    }

    const av = avaliacoesTurma[i];
    progress.innerText = 'Adicionando ' + (i + 1) + ' de ' + avaliacoesTurma.length + '...';
    detail.innerText = av.descricao + ' (' + av.data_avaliacao + ')';

    try {
      const formData = new FormData();
      formData.append('_method', 'POST');
      formData.append('data[Avaliacao][classe_id]', classeId);
      formData.append('data[Avaliacao][descricao]', av.descricao);
      formData.append('data[Avaliacao][etapa_avaliacao_id]', av.etapa_avaliacao_id);
      formData.append('data[Avaliacao][tipo_avaliacao_id]', av.tipo_avaliacao_id);
      formData.append('data[Avaliacao][tipo_avaliacao_observacao]', '');
      formData.append('data[Avaliacao][data_avaliacao]', av.data_avaliacao);
      formData.append('data[Avaliacao][valor]', av.valor);
      formData.append('data[Avaliacao][metodo_calculo]', av.metodo_calculo);
      formData.append('data[Avaliacao][peso]', av.peso || '');

      const resp = await fetch('/administrativo/Avaliacoes/adicionar', {
        method: 'POST',
        credentials: 'same-origin',
        body: formData
      });

      if (resp.ok) {
        sucessos++;
      } else {
        falhas++;
        erros.push(av.descricao + ': HTTP ' + resp.status);
      }
    } catch (err) {
      falhas++;
      erros.push(av.descricao + ': ' + err.message);
    }

    if (i < avaliacoesTurma.length - 1) {
      await sleep(DELAY);
    }
  }

  // Resultado final
  title.innerText = cancelled ? 'Cancelado' : 'Concluído!';
  progress.style.background = falhas > 0 ? '#e65100' : '#2e7d32';
  progress.innerText = sucessos + ' avaliações adicionadas' + (falhas > 0 ? ', ' + falhas + ' falhas' : '');
  detail.innerText = erros.length > 0 ? 'Erros: ' + erros.join(' | ') : 'Recarregue a página para ver as avaliações.';
  
  btnCancel.innerText = 'Fechar';
  btnCancel.style.background = '#555';
  btnCancel.onclick = () => {
    document.body.removeChild(overlay);
    if (sucessos > 0) window.location.reload();
  };
})();`;
}

export function generatePreenchimentoPropostaBookmarkletUrl(propostas) {
  const script = generatePreenchimentoPropostaScript(propostas);
  return 'javascript:' + encodeURIComponent(script);
}

export function generatePreenchimentoPropostaScript(propostas) {
  return `/**
 * Script de Preenchimento Automático da Proposta de Trabalho
 * Executa na página de proposta de trabalho do sistema acadêmico.
 * NÃO use o console (F12) — use o bookmarklet (favoritos).
 */
(function() {
  const PROPOSTAS = ${JSON.stringify(propostas)};
  const $ = window.jQuery;

  if (!$ || !$.fn.chosen) {
    alert('Erro: jQuery ou Chosen.js não encontrado na página.\\nCertifique-se de estar na página de Proposta de Trabalho do sistema acadêmico.');
    return;
  }

  const tabela = document.getElementById('tabelaLote');
  if (!tabela) {
    alert('Erro: Tabela #tabelaLote não encontrada.\\nCertifique-se de estar na página correta.');
    return;
  }

  // Overlay de progresso
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,0.7);z-index:99999;display:flex;justify-content:center;align-items:center;flex-direction:column;color:white;font-family:Arial,sans-serif;';

  const title = document.createElement('h1');
  title.innerText = 'Preenchendo Proposta de Trabalho...';
  title.style.cssText = 'font-size:28px;margin-bottom:16px;text-shadow:2px 2px 4px #000;';

  const progress = document.createElement('p');
  progress.style.cssText = 'font-size:20px;background:#1565C0;padding:12px 24px;border-radius:8px;margin-bottom:12px;';
  progress.innerText = 'Preparando...';

  overlay.appendChild(title);
  overlay.appendChild(progress);
  document.body.appendChild(overlay);

  let sucessos = 0;
  let falhas = 0;

  for (let i = 0; i < PROPOSTAS.length; i++) {
    const p = PROPOSTAS[i];
    progress.innerText = 'Linha ' + (i + 1) + ' de ' + PROPOSTAS.length + '...';

    try {
      // --- Conteúdo (multi-select com possibilidade de criar novos) ---
      const selConteudo = document.getElementById('Proposta' + i + 'Conteudo');
      if (selConteudo && p.conteudos && p.conteudos.length > 0) {
        // Deselect all
        for (let opt of selConteudo.options) { opt.selected = false; }

        p.conteudos.forEach(function(texto) {
          let found = false;
          for (let opt of selConteudo.options) {
            if (opt.value === texto || opt.textContent.trim() === texto) {
              opt.selected = true;
              found = true;
              break;
            }
          }
          if (!found) {
            // Criar nova option para conteúdos que não existem no select
            const newOpt = document.createElement('option');
            newOpt.value = texto;
            newOpt.textContent = texto;
            newOpt.selected = true;
            selConteudo.appendChild(newOpt);
          }
        });

        $('#Proposta' + i + 'Conteudo').trigger('chosen:updated');
      }

      // --- Técnica de Ensino (multi-select por ID) ---
      const selTecnica = document.getElementById('Proposta' + i + 'TecnicaEnsino');
      if (selTecnica && p.tecnicas && p.tecnicas.length > 0) {
        for (let opt of selTecnica.options) { opt.selected = false; }

        p.tecnicas.forEach(function(id) {
          const idStr = String(id);
          for (let opt of selTecnica.options) {
            if (opt.value === idStr) {
              opt.selected = true;
              break;
            }
          }
        });

        $('#Proposta' + i + 'TecnicaEnsino').trigger('chosen:updated');
      }

      // --- Recurso de Ensino (multi-select por ID) ---
      const selRecurso = document.getElementById('Proposta' + i + 'RecursoEnsino');
      if (selRecurso && p.recursos && p.recursos.length > 0) {
        for (let opt of selRecurso.options) { opt.selected = false; }

        p.recursos.forEach(function(id) {
          const idStr = String(id);
          for (let opt of selRecurso.options) {
            if (opt.value === idStr) {
              opt.selected = true;
              break;
            }
          }
        });

        $('#Proposta' + i + 'RecursoEnsino').trigger('chosen:updated');
      }

      sucessos++;
    } catch (err) {
      falhas++;
    }
  }

  // Resultado
  title.innerText = 'Concluído!';
  progress.style.background = falhas > 0 ? '#e65100' : '#2e7d32';
  progress.innerText = sucessos + ' linhas preenchidas' + (falhas > 0 ? ', ' + falhas + ' falhas' : '');

  const btnFechar = document.createElement('button');
  btnFechar.innerText = 'Fechar';
  btnFechar.style.cssText = 'margin-top:20px;padding:10px 24px;font-size:14px;cursor:pointer;background:#555;color:white;border:none;border-radius:6px;';
  btnFechar.onclick = function() { document.body.removeChild(overlay); };
  overlay.appendChild(btnFechar);
})();`;
}
