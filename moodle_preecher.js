/**
 * Script de Automação de Notas para Moodle (Avaliação Rápida)
 * 
 * Como usar:
 * 1. Acesse a página da sua atividade no Moodle.
 * 2. Clique em "Ver todos os envios".
 * 3. Role até o final da página e marque a opção "Avaliação rápida".
 * 4. Pressione F12 para abrir o Console do Navegador (ou clique com botão direito -> Inspecionar -> aba "Console").
 * 5. Copie todo o código deste arquivo, cole no Console e aperte Enter.
 * 6. Um botão verde "Carregar Notas CSV" aparecerá no canto inferior direito.
 * 7. Clique nele, selecione o CSV baixado pelo Avaliador WEB e as notas serão preenchidas!
 * 8. Quando tudo estiver preenchido, role a página até o fim e clique em "Salvar todas as avaliações rápidas".
 */

(function() {
  // Evitar criar o botão mais de uma vez
  if (document.getElementById('moodle-auto-grader-btn')) {
    alert('O botão de Carregar CSV já está na tela!');
    return;
  }

  // 1. Criar interface flutuante (Botão de Upload)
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

  // 2. Lógica para ler e processar o arquivo CSV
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
    // Quebrar em linhas
    const lines = csvText.trim().split('\n');
    if (lines.length < 2) {
      alert('O CSV parece estar vazio ou inválido.');
      return;
    }

    // Criar um mapa de Aluno -> Dados
    // Formato esperado: nome;nota;comentario;plagio
    const gradesMap = new Map();
    
    // Ignorar o cabeçalho (linha 0)
    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(';');
      if (parts.length >= 3) {
        // Converter o nome para minúsculas e remover acentos para facilitar a busca
        const nome = normalizeText(parts[0]);
        const nota = parts[1].trim();
        const comentario = parts[2].trim().replace(/,/g, ';'); // Restaurar ponto-e-vírgula se houver
        gradesMap.set(nome, { nota, comentario });
      }
    }

    fillMoodleFields(gradesMap);
  }

  // 3. Preencher os campos no Moodle
  function fillMoodleFields(gradesMap) {
    let preenchidos = 0;
    let naoEncontrados = [];

    // Pegar todas as células de usuário da tabela
    const userCells = document.querySelectorAll('.username');

    if (userCells.length === 0) {
      alert('Nenhum aluno encontrado na página. A "Avaliação Rápida" está ativada no fim da página?');
      return;
    }

    userCells.forEach(cell => {
      const row = cell.closest('tr');
      if (!row) return;

      // === NOME DO ALUNO ===
      // Seleciona o link <a> que contém o nome.
      const aTag = cell.querySelector('a');
      let studentName = '';
      if (aTag) {
        // Clona para poder remover a bolinha de iniciais (ex: <span>CS</span>) e ficar só o nome real
        const clone = aTag.cloneNode(true);
        const spanInitials = clone.querySelector('.userinitials');
        if (spanInitials) spanInitials.remove();
        
        studentName = normalizeText(clone.textContent);
      }

      // === CAMPO DE NOTA ===
      // Procura input que o name começa com quickgrade_
      const gradeInput = row.querySelector('input.quickgrade[name^="quickgrade_"]');
      
      // Se tiver input de nota, pegamos o ID dele para achar o textarea de comentário
      if (gradeInput) {
        const userIdMatch = gradeInput.name.match(/quickgrade_(\d+)/);
        const userId = userIdMatch ? userIdMatch[1] : null;

        // === CAMPO DE COMENTÁRIO ===
        const commentInput = row.querySelector(`textarea[name="quickgrade_comments_${userId}"]`);

        // Procurar o aluno no Map de notas do CSV
        const data = findGradeForStudent(studentName, gradesMap);

        if (data) {
          let finalNota = data.nota;
          let finalComentario = data.comentario;

          // === VERIFICAR ATRASO ===
          const lateDiv = row.querySelector('.latesubmission');
          if (lateDiv && finalNota !== '') {
            const lateText = lateDiv.textContent.trim(); // Ex: "5 dias 10 horas atrasado"
            const dayMatch = lateText.match(/(\d+)\s*dia/);
            let atrasoDias = dayMatch ? parseInt(dayMatch[1], 10) : 0;
            
            // Se houver qualquer fração de hora ou minuto, arredondamos para cima (conta como mais 1 dia)
            const hourMatch = lateText.match(/(\d+)\s*hora/);
            const minMatch = lateText.match(/(\d+)\s*min/);
            const secMatch = lateText.match(/(\d+)\s*seg/);
            if (hourMatch || minMatch || secMatch || (atrasoDias === 0 && lateText.toLowerCase().includes('atrasado'))) {
              atrasoDias += 1;
            }

            if (atrasoDias > 0) {
              let notaNum = parseFloat(finalNota.replace(',', '.'));
              if (!isNaN(notaNum)) {
                const penalty = atrasoDias * 0.5;
                notaNum = Math.max(0, notaNum - penalty); // Evita que a nota fique negativa
                
                finalNota = notaNum.toString().replace('.', ',');
                const penaltyMsg = `[Penalidade de atraso: ${lateText} -> Desconto de -${penalty.toString().replace('.', ',')} pontos]`;
                
                if (finalComentario) {
                  finalComentario += `\n${penaltyMsg}`;
                } else {
                  finalComentario = penaltyMsg;
                }
              }
            }
          }

          // Preencher nota
          if (finalNota !== '') {
            gradeInput.value = finalNota;
          }
          
          // Preencher comentário
          if (commentInput && finalComentario !== '') {
            commentInput.value = finalComentario;
          }

          // Disparar eventos para avisar o navegador/Moodle que o valor mudou
          gradeInput.dispatchEvent(new Event('change', { bubbles: true }));
          if (commentInput) commentInput.dispatchEvent(new Event('change', { bubbles: true }));

          preenchidos++;
        } else {
          // O aluno está na página do Moodle, mas não estava no CSV
          naoEncontrados.push(studentName);
        }
      }
    });

    // Feedback final
    btn.textContent = `Sucesso! (${preenchidos} lançados)`;
    btn.style.background = '#007bff';
    
    console.log('✅ Alunos preenchidos com sucesso:', preenchidos);
    if (naoEncontrados.length > 0) {
      console.warn('⚠️ Alunos listados na tela, mas não encontrados no CSV:', naoEncontrados);
    }
    
    setTimeout(() => {
      alert(`Foram preenchidas as notas de ${preenchidos} alunos!\n\nLembre-se de rolar a página até o final e clicar no botão "Salvar todas as avaliações rápidas" do Moodle para gravar definitivamente as notas.`);
    }, 500);
  }

  // Função auxiliar para normalizar nomes (tirar acentos, minúsculas, aparar espaços)
  function normalizeText(text) {
    if (!text) return '';
    return text
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, ""); // remove acentos
  }

  // Função auxiliar para encontrar o aluno de forma flexível (ex: se o nome do Moodle for muito grande)
  function findGradeForStudent(moodleName, gradesMap) {
    // 1. Busca exata primeiro
    if (gradesMap.has(moodleName)) {
      return gradesMap.get(moodleName);
    }

    // 2. Busca parcial (caso o nome da pasta no zip fosse ligeiramente diferente)
    // Procuramos se o nome do moodle CONTÉM o nome do CSV ou vice-versa
    for (const [csvName, data] of gradesMap.entries()) {
      // Como Moodle tem o nome completo ("carolina souza e souza")
      // e o CSV pode ter "carolina souza" ou similar.
      if (moodleName.includes(csvName) || csvName.includes(moodleName)) {
        return data;
      }
    }

    return null;
  }

})();

