'use client';

import { useState, useCallback } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import { useToast } from '@/contexts/ToastContext';

// O script do Coletor - executa na página "Relatório do Avaliador" (Grader report) no Moodle
const COLLECTOR_SCRIPT = `(function() {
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
        const allNameRows = document.querySelectorAll(\`tr[data-uid="\${uid}"]\`);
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
        const allNameRows = document.querySelectorAll(\`tr[data-uid="\${uid}"]\`);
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
          const allNameRows = document.querySelectorAll(\`tr[data-uid="\${uid}"]\`);
          allNameRows.forEach(r => {
            const found = r.querySelector(\`[data-itemid="\${item.id}"]\`);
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

// O script do Preenchedor (Avaliação Rápida) - executa na página da atividade onde há a opção "Avaliação rápida"
const PREENCHEDOR_SCRIPT = `(function() {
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

    fillMoodleFields(gradesMap);
  }

  function fillMoodleFields(gradesMap) {
    let preenchidos = 0;
    let naoEncontrados = [];

    const userCells = document.querySelectorAll('.username');

    if (userCells.length === 0) {
      alert('Nenhum aluno encontrado na página. A "Avaliação Rápida" está ativada no fim da página?');
      return;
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
          let finalNota = data.nota;
          let finalComentario = data.comentario;

          const lateDiv = row.querySelector('.latesubmission');
          if (lateDiv && finalNota !== '') {
            const lateText = lateDiv.textContent.trim();
            const dayMatch = lateText.match(/(\\d+)\\s*dia/);
            let atrasoDias = dayMatch ? parseInt(dayMatch[1], 10) : 0;
            
            const hourMatch = lateText.match(/(\\d+)\\s*hora/);
            const minMatch = lateText.match(/(\\d+)\\s*min/);
            const secMatch = lateText.match(/(\\d+)\\s*seg/);
            if (hourMatch || minMatch || secMatch || (atrasoDias === 0 && lateText.toLowerCase().includes('atrasado'))) {
              atrasoDias += 1;
            }

            if (atrasoDias > 0) {
              let notaNum = parseFloat(finalNota.replace(',', '.'));
              if (!isNaN(notaNum)) {
                const penalty = atrasoDias * 0.5;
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

    btn.textContent = \`Sucesso! (\${preenchidos} lançados)\`;
    btn.style.background = '#007bff';
    
    console.log('✅ Alunos preenchidos com sucesso:', preenchidos);
    if (naoEncontrados.length > 0) {
      console.warn('⚠️ Alunos listados na tela, mas não encontrados no CSV:', naoEncontrados);
    }
    
    setTimeout(() => {
      alert(\`Foram preenchidas as notas de \${preenchidos} alunos!\\n\\nLembre-se de rolar a página até o final e clicar no botão "Salvar todas as avaliações rápidas" do Moodle para gravar definitivamente as notas.\`);
    }, 500);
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

})();`;

function normalizeText(text) {
  if (!text) return '';
  return text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export default function ColetorNotasPage() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('coletor'); // 'coletor' ou 'preenchedor'
  
  // Estados do Coletor
  const [grades, setGrades] = useState(null); // { headers: [], data: [][] }
  const [pasteValue, setPasteValue] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortCol, setSortCol] = useState(null);
  const [sortDir, setSortDir] = useState('asc');

  const copyScript = useCallback((script, message) => {
    navigator.clipboard.writeText(script).then(() => {
      toast.success(message);
    }).catch(() => {
      toast.error('Erro ao copiar. Tente manualmente.');
    });
  }, [toast]);

  const handlePaste = useCallback((text) => {
    const value = text || pasteValue;
    if (!value.trim()) return;

    try {
      const parsed = JSON.parse(value);
      if (parsed.headers && parsed.data) {
        setGrades(parsed);
        setPasteValue('');
        toast.success(`${parsed.data.length} alunos importados com sucesso!`);
        return;
      }
    } catch {
      // Not JSON, try parsing as CSV/TSV
    }

    // Try parsing as tab-separated or semicolon-separated
    const lines = value.trim().split('\n');
    if (lines.length >= 2) {
      const separator = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
      const headers = lines[0].split(separator).map(h => h.trim());
      const data = lines.slice(1).map(line => line.split(separator).map(c => c.trim())).filter(row => row.some(c => c.length > 0));

      if (data.length > 0) {
        setGrades({ headers, data, timestamp: new Date().toISOString() });
        setPasteValue('');
        toast.success(`${data.length} alunos importados com sucesso!`);
        return;
      }
    }

    toast.error('Formato não reconhecido. Use o script no Moodle ou cole dados em CSV/TSV.');
  }, [pasteValue, toast]);

  const handleSort = (colIndex) => {
    if (sortCol === colIndex) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortCol(colIndex);
      setSortDir('asc');
    }
  };

  const exportCSV = () => {
    if (!grades) return;
    const sep = ';';
    const lines = [grades.headers.join(sep)];
    grades.data.forEach(row => lines.push(row.join(sep)));
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `notas_moodle_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV exportado!');
  };

  const exportExcel = async () => {
    if (!grades) return;
    try {
      const XLSX = (await import('xlsx')).default;
      const wsData = [grades.headers, ...grades.data];
      const ws = XLSX.utils.aoa_to_sheet(wsData);
      
      // Auto-width columns
      const colWidths = grades.headers.map((h, i) => {
        const maxLen = Math.max(h.length, ...grades.data.map(row => (row[i] || '').length));
        return { wch: Math.min(maxLen + 2, 40) };
      });
      ws['!cols'] = colWidths;

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Notas');
      XLSX.writeFile(wb, `notas_moodle_${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast.success('Excel exportado!');
    } catch {
      toast.error('Erro ao gerar Excel.');
    }
  };

  // Filter and sort data
  const getDisplayData = () => {
    if (!grades) return [];
    let data = [...grades.data];

    if (searchQuery.trim()) {
      const q = normalizeText(searchQuery);
      data = data.filter(row => row.some(cell => normalizeText(cell).includes(q)));
    }

    if (sortCol !== null) {
      data.sort((a, b) => {
        const va = a[sortCol] || '';
        const vb = b[sortCol] || '';
        // Try numeric sort
        const na = parseFloat(va.replace(',', '.'));
        const nb = parseFloat(vb.replace(',', '.'));
        if (!isNaN(na) && !isNaN(nb)) {
          return sortDir === 'asc' ? na - nb : nb - na;
        }
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      });
    }

    return data;
  };

  const displayData = getDisplayData();

  return (
    <>
      <PageHeader title="Ferramentas Moodle" subtitle="Extraia notas ou lance notas no Moodle">
        {activeTab === 'coletor' && grades && (
          <div className="flex gap-2">
            <button onClick={exportCSV} className="btn btn-sm btn-outline gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              CSV
            </button>
            <button onClick={exportExcel} className="btn btn-sm btn-success gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              Excel
            </button>
          </div>
        )}
      </PageHeader>

      {/* Tabs */}
      <div className="flex justify-center mb-8">
        <div role="tablist" className="tabs tabs-boxed p-1 bg-base-200/50">
          <button 
            role="tab" 
            className={`tab px-6 h-10 transition-all ${activeTab === 'coletor' ? 'tab-active bg-emerald-500 text-white font-semibold' : ''}`}
            onClick={() => setActiveTab('coletor')}
          >
            Coletor de Notas
          </button>
          <button 
            role="tab" 
            className={`tab px-6 h-10 transition-all ${activeTab === 'preenchedor' ? 'tab-active bg-emerald-500 text-white font-semibold' : ''}`}
            onClick={() => setActiveTab('preenchedor')}
          >
            Preenchedor de Notas
          </button>
        </div>
      </div>

      {activeTab === 'coletor' && (
        <>
          {!grades ? (
            /* Paste/Import Area */
            <div className="max-w-3xl mx-auto">
              <div className="mb-8">
                <div className="flex items-center gap-3 mb-4">
                  <span className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white text-sm font-bold shadow-lg">1</span>
                  <h3 className="text-lg font-semibold">Copie o script</h3>
                </div>
                <div className="rounded-xl border border-base-300/50 bg-base-200/50 p-5">
                  <p className="text-sm text-base-content/60 mb-4">
                    Abra a <strong>página de Relatório de Notas do Moodle</strong>, pressione <kbd className="kbd kbd-sm">F12</kbd> para abrir o Console, 
                    e cole o script copiado abaixo.
                  </p>
                  <button onClick={() => copyScript(COLLECTOR_SCRIPT, 'Script copiado! Cole no console da página de Relatório de Notas do Moodle.')} className="btn btn-sm bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-none gap-2 hover:shadow-lg hover:shadow-emerald-500/20 transition-shadow">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                    Copiar Script do Coletor
                  </button>
                  <details className="mt-3">
                    <summary className="text-xs text-base-content/30 cursor-pointer hover:text-base-content/50">Ver código do script</summary>
                    <pre className="mt-2 p-3 rounded-lg bg-base-300/50 text-xs overflow-x-auto max-h-60 overflow-y-auto">
                      <code>{COLLECTOR_SCRIPT}</code>
                    </pre>
                  </details>
                </div>
              </div>

              {/* Step 2: Paste Data */}
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <span className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white text-sm font-bold shadow-lg">2</span>
                  <h3 className="text-lg font-semibold">Cole os dados aqui</h3>
                </div>
                <div className="rounded-xl border-2 border-dashed border-base-300/50 hover:border-emerald-500/50 bg-base-200/30 transition-colors p-6">
                  <textarea
                    className="textarea textarea-bordered w-full h-40 bg-transparent resize-none text-sm font-mono"
                    placeholder={'Cole aqui os dados copiados do Moodle...\n\nFormatos aceitos:\n• JSON do script do Coletor\n• Texto separado por tab (copiar da tabela)\n• CSV (separado por ; ou ,)'}
                    value={pasteValue}
                    onChange={(e) => setPasteValue(e.target.value)}
                    onPaste={(e) => {
                      setTimeout(() => handlePaste(e.target.value), 50);
                    }}
                  />
                  <div className="flex justify-end mt-3">
                    <button
                      onClick={() => handlePaste()}
                      disabled={!pasteValue.trim()}
                      className="btn btn-sm bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-none gap-2 disabled:opacity-40"
                    >
                      Importar Dados
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Data Table */
            <div>
              {/* Toolbar */}
              <div className="flex items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="absolute left-3 top-1/2 -translate-y-1/2 text-base-content/30">
                      <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                    </svg>
                    <input
                      type="text"
                      className="input input-sm input-bordered pl-9 w-64"
                      placeholder="Buscar aluno..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                  <span className="text-sm text-base-content/40">
                    {displayData.length} de {grades.data.length} aluno{grades.data.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <button
                  onClick={() => { setGrades(null); setSearchQuery(''); setSortCol(null); }}
                  className="btn btn-sm btn-ghost gap-2 text-base-content/50"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
                  Nova coleta
                </button>
              </div>

              {/* Table */}
              <div className="overflow-x-auto rounded-xl border border-base-300/50">
                <table className="table table-sm table-zebra w-full">
                  <thead>
                    <tr className="bg-base-200/80">
                      <th className="text-xs text-base-content/40 w-10">#</th>
                      {grades.headers.map((h, i) => (
                        <th
                          key={i}
                          onClick={() => handleSort(i)}
                          className="text-xs text-base-content/60 cursor-pointer hover:text-base-content transition-colors select-none"
                        >
                          <div className="flex items-center gap-1">
                            <span className="truncate max-w-[150px]">{h}</span>
                            {sortCol === i && (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={sortDir === 'desc' ? 'rotate-180' : ''}>
                                <polyline points="18 15 12 9 6 15"/>
                              </svg>
                            )}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {displayData.map((row, ri) => (
                      <tr key={ri} className="hover:bg-base-300/30 transition-colors">
                        <td className="text-xs text-base-content/30">{ri + 1}</td>
                        {row.map((cell, ci) => {
                          // Highlight low grades
                          const num = parseFloat(cell.replace(',', '.'));
                          const isLow = !isNaN(num) && num < 6 && ci > 0;
                          const isHigh = !isNaN(num) && num >= 9 && ci > 0;
                          return (
                            <td
                              key={ci}
                              className={`text-sm ${
                                isLow ? 'text-error font-semibold' :
                                isHigh ? 'text-success font-semibold' :
                                ci === 0 ? 'font-medium' : 'text-base-content/70'
                              }`}
                            >
                              {cell || '—'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Summary */}
              <div className="mt-4 flex gap-4">
                <div className="rounded-lg border border-base-300/30 bg-base-200/30 px-4 py-3 flex-1">
                  <p className="text-xs text-base-content/40 mb-1">Total de alunos</p>
                  <p className="text-2xl font-bold">{grades.data.length}</p>
                </div>
                <div className="rounded-lg border border-base-300/30 bg-base-200/30 px-4 py-3 flex-1">
                  <p className="text-xs text-base-content/40 mb-1">Colunas</p>
                  <p className="text-2xl font-bold">{grades.headers.length}</p>
                </div>
                <div className="rounded-lg border border-base-300/30 bg-base-200/30 px-4 py-3 flex-1">
                  <p className="text-xs text-base-content/40 mb-1">Coletado em</p>
                  <p className="text-sm font-semibold mt-1">
                    {grades.timestamp ? new Date(grades.timestamp).toLocaleString('pt-BR') : '—'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {activeTab === 'preenchedor' && (
        <div className="max-w-3xl mx-auto">
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-4">
              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white text-sm font-bold shadow-lg">1</span>
              <h3 className="text-lg font-semibold">Copie o script do Preenchedor</h3>
            </div>
            
            <div className="rounded-xl border border-base-300/50 bg-base-200/50 p-5 mb-6">
              <p className="text-sm text-base-content/60 mb-4">
                Abra a página da atividade no Moodle, clique em "Ver todos os envios", marque a opção "Avaliação rápida" (no final da página) e cole este script no Console (<kbd className="kbd kbd-sm">F12</kbd>).
              </p>
              
              <button onClick={() => copyScript(PREENCHEDOR_SCRIPT, 'Script copiado! Cole no console da página da Atividade no Moodle.')} className="btn btn-sm bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-none gap-2 hover:shadow-lg hover:shadow-emerald-500/20 transition-shadow">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                Copiar Script do Preenchedor
              </button>
              
              <details className="mt-3">
                <summary className="text-xs text-base-content/30 cursor-pointer hover:text-base-content/50">Ver código do script</summary>
                <pre className="mt-2 p-3 rounded-lg bg-base-300/50 text-xs overflow-x-auto max-h-60 overflow-y-auto">
                  <code>{PREENCHEDOR_SCRIPT}</code>
                </pre>
              </details>
            </div>

            <div className="rounded-xl border border-base-300/50 bg-base-200/30 p-6">
              <h4 className="text-base font-bold mb-4">📋 Como utilizar o preenchedor</h4>
              <div className="space-y-4">
                {[
                  { n: 1, text: 'Gere as Notas', detail: 'Baixe o CSV de notas pelo Avaliador WEB (botão "Baixar Notas").' },
                  { n: 2, text: 'Vá para o Moodle', detail: 'Abra a atividade e clique em "Ver todos os envios".' },
                  { n: 3, text: 'Habilite a Avaliação rápida', detail: 'No fim da página de notas da atividade.' },
                  { n: 4, text: 'Abra o console (F12) e cole o script', detail: 'Cole o script acima e aperte Enter.' },
                  { n: 5, text: 'Faça upload do CSV', detail: 'Um botão verde vai aparecer no Moodle. Clique e selecione o CSV.' },
                  { n: 6, text: 'Salve no Moodle', detail: 'Após as notas serem preenchidas, clique em "Salvar todas as avaliações rápidas".' },
                ].map((step) => (
                  <div key={step.n} className="flex gap-3">
                    <span className="w-7 h-7 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white text-xs font-bold shrink-0 mt-0.5">
                      {step.n}
                    </span>
                    <div>
                      <p className="text-sm font-medium">{step.text}</p>
                      <p className="text-xs text-base-content/40">{step.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
