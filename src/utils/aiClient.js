/**
 * Integração de IA via OmniRoute
 * ─────────────────────────────────────────────────────────────
 * As chamadas passam pela Route Handler /api/ai, que repassa ao
 * OmniRoute (gateway local). A chave nunca chega ao navegador.
 * Usado para:
 *  1. Avaliação detalhada de trabalhos HTML/CSS/JS e React
 *  2. Avaliação visual de prints
 *  3. Verificação de plágio com IA
 */

/**
 * Nome do modelo exibido na interface (definido em next.config.mjs).
 */
export const AI_MODEL_LABEL = `OmniRoute (${process.env.AI_MODEL_LABEL || 'auto'})`;

/**
 * Verifica se a IA está configurada (OMNIROUTE_API_KEY presente no servidor).
 */
export function isAIAvailable() {
  return process.env.AI_ENABLED === '1';
}

/**
 * Envia uma lista de parts ao OmniRoute via /api/ai.
 * @param {Array<{text: string}|{image: string}>} parts - Texto ou imagem (data URL)
 * @returns {Promise<string>}
 */
async function callAI(parts) {
  const response = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ parts }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Erro na IA: ${response.status} ${response.statusText}`);
  }
  return data.text || '';
}

/**
 * Avalia um trabalho de aluno usando IA.
 * Adapta o prompt ao tipo de foco (HTML, CSS ou JS).
 *
 * @param {object} gabarito - { html, css, js }
 * @param {object} student - { html, css, js, name, scores }
 * @returns {Promise<string>} - Avaliação em texto
 */
export async function evaluateWithAI(gabarito, student) {
  const focusType = student.scores?.focusType || 'html';
  const scores = student.scores || {};

  // Determine which code to send based on focus
  let gabCode, studCode, techName, scoreDetails;

  if (focusType === 'js') {
    gabCode = gabarito.js || '';
    studCode = student.js || '';
    techName = 'JavaScript';
    scoreDetails = `- Estrutura: ${scores.dim1}% (palavras-chave e controle de fluxo)
- Funções/Variáveis: ${scores.dim2}% (identificadores usados)
- Padrões: ${scores.dim3}% (padrões de API/DOM)
- Score Final: ${scores.final}%`;
  } else if (focusType === 'css') {
    gabCode = gabarito.css || '';
    studCode = student.css || '';
    techName = 'CSS';
    scoreDetails = `- Seletores: ${scores.dim1}% (seletores CSS usados)
- Propriedades: ${scores.dim2}% (propriedades CSS usadas)
- Valores: ${scores.dim3}% (pares propriedade:valor)
- Score Final: ${scores.final}%`;
  } else {
    gabCode = gabarito.html || '';
    studCode = student.html || '';
    techName = 'HTML';
    scoreDetails = `- Tags: ${scores.dim1}% (uso correto das tags HTML)
- Hierarquia DOM: ${scores.dim2}% (estrutura do documento)
- Texto: ${scores.dim3}% (conteúdo textual)
- Score Final: ${scores.final}%`;
  }

  const langTag = focusType === 'js' ? 'javascript' : focusType;

  const prompt = `Você é um professor avaliando um trabalho de ${techName} de um aluno.

## Gabarito (referência):
\`\`\`${langTag}
${gabCode.substring(0, 3000)}
\`\`\`

## Trabalho do aluno "${student.name}":
\`\`\`${langTag}
${studCode.substring(0, 3000)}
\`\`\`

## Scores automáticos:
${scoreDetails}

Por favor, forneça uma avaliação detalhada em português do Brasil focada em ${techName}:
1. **Pontos positivos**: O que o aluno fez bem
2. **Erros encontrados**: ${focusType === 'html' ? 'Tags incorretas, estrutura errada, elementos faltando' : focusType === 'css' ? 'Seletores incorretos, propriedades faltando, problemas de estilo' : 'Funções incorretas, lógica errada, padrões faltando'}
3. **Sugestões de melhoria**: Como o aluno pode melhorar
4. **Nota geral**: Sua opinião sobre o trabalho (concordando ou discordando do score automático)

Seja construtivo e educativo. Mantenha a resposta concisa (máximo 300 palavras).`;

  return await callAI([{ text: prompt }]);
}

/**
 * Verifica plágio entre dois trabalhos usando IA.
 *
 * @param {string} htmlA - HTML do aluno A
 * @param {string} htmlB - HTML do aluno B
 * @param {string} nameA - Nome do aluno A
 * @param {string} nameB - Nome do aluno B
 * @param {number} similarity - % similaridade calculada
 * @param {Array} sharedErrors - Erros em comum detectados
 * @returns {Promise<string>} - Análise de plágio
 */
export async function checkPlagiarismWithAI(htmlA, htmlB, nameA, nameB, similarity, sharedErrors) {
  const errorsText = sharedErrors.length > 0
    ? `Erros HTML em comum detectados:
${sharedErrors.map(e => `- Tag inválida "<${e.tag}>" na profundidade ${e.depth}, posição ~${e.posA}/${e.posB}`).join('\n')}`
    : 'Nenhum erro HTML em comum detectado.';

  const prompt = `Você é um professor verificando possível plágio entre dois trabalhos HTML.

## Trabalho de "${nameA}":
\`\`\`html
${htmlA.substring(0, 2500)}
\`\`\`

## Trabalho de "${nameB}":
\`\`\`html
${htmlB.substring(0, 2500)}
\`\`\`

## Dados da análise automática:
- Similaridade estrutural: ${similarity}%
- ${errorsText}

Analise e responda em português do Brasil:
1. **Probabilidade de plágio**: Alta, Média, Baixa ou Improvável
2. **Evidências**: O que indica plágio (ou não)
3. **Padrões suspeitos**: Erros iguais, estrutura idêntica, formatação similar
4. **Conclusão**: Sua opinião final

Considere que alunos seguindo o mesmo gabarito naturalmente terão alguma similaridade.
Erros IGUAIS (especialmente tags HTML inválidas no mesmo local) são um forte indicador de cópia.
Mantenha a resposta concisa (máximo 250 palavras).`;

  return await callAI([{ text: prompt }]);
}

/**
 * Monta uma part de imagem a partir de uma data URL.
 * @param {string} dataUrl - ex: "data:image/png;base64,iVBOR..."
 * @returns {{image: string}}
 */
function imagePart(dataUrl) {
  if (!/^data:[^;]+;base64,./.test(dataUrl)) throw new Error('Invalid data URL');
  return { image: dataUrl };
}

/**
 * Avalia prints de um aluno comparando com o gabarito usando um modelo com visão.
 *
 * O gabarito pode ser:
 *  - Código HTML/CSS/JS (enviado como texto)
 *  - Imagens (enviadas como data URL)
 *
 * @param {object} options
 * @param {string} options.studentName - Nome do aluno
 * @param {Array<string>} options.studentImages - Data URLs dos prints do aluno
 * @param {Array<string>} [options.gabaritoImages] - Data URLs das imagens do gabarito
 * @param {object} [options.gabaritoCode] - { html, css, js } código do gabarito
 * @returns {Promise<{nota: number, feedback: string}>}
 */
export async function evaluatePrintWithAI({ studentName, studentImages, gabaritoImages, gabaritoCode }) {
  const parts = [];

  // Gabarito
  if (gabaritoImages && gabaritoImages.length > 0) {
    parts.push({ text: 'GABARITO (imagens de referência):' });
    for (const imgUrl of gabaritoImages.slice(0, 3)) {
      parts.push(imagePart(imgUrl));
    }
  } else if (gabaritoCode) {
    let codeText = '';
    if (gabaritoCode.html) codeText += `HTML:\n\`\`\`html\n${gabaritoCode.html.substring(0, 2000)}\n\`\`\`\n\n`;
    if (gabaritoCode.css) codeText += `CSS:\n\`\`\`css\n${gabaritoCode.css.substring(0, 1500)}\n\`\`\`\n\n`;
    if (gabaritoCode.js) codeText += `JS:\n\`\`\`javascript\n${gabaritoCode.js.substring(0, 1500)}\n\`\`\`\n\n`;
    parts.push({ text: `GABARITO (código de referência):\n${codeText}` });
  }

  // Student prints
  parts.push({ text: `\nPRINTS DO ALUNO "${studentName}":` });
  for (const imgUrl of studentImages.slice(0, 5)) {
    parts.push(imagePart(imgUrl));
  }

  // Prompt
  parts.push({
    text: `\nVocê é um professor avaliando o trabalho visual de um aluno de desenvolvimento web.

Compare os prints/screenshots do aluno com o gabarito (referência) acima.

Responda em português do Brasil no seguinte formato:

NOTA: [número de 0 a 100]

FEEDBACK:
1. **Semelhanças com o gabarito**: O que o aluno reproduziu corretamente
2. **Diferenças encontradas**: Elementos faltando, posicionamento errado, cores diferentes, etc.
3. **Qualidade geral**: Layout, responsividade, atenção aos detalhes
4. **Sugestões**: Como o aluno pode melhorar

Seja justo e educativo. A nota deve refletir a fidelidade visual ao gabarito.
Mantenha a resposta concisa (máximo 300 palavras).`
  });

  const result = await callAI(parts);

  // Parse nota from response
  const notaMatch = result.match(/NOTA:\s*(\d{1,3})/i);
  const nota = notaMatch ? Math.min(100, Math.max(0, parseInt(notaMatch[1], 10))) : null;

  // Extract feedback (everything after NOTA line)
  const feedbackMatch = result.match(/FEEDBACK:\s*([\s\S]*)/i);
  const feedback = feedbackMatch ? feedbackMatch[1].trim() : result;

  return { nota, feedback };
}

/**
 * Compara prints de dois alunos para verificar plágio visual com IA.
 *
 * @param {Array<string>} imagesA - Data URLs do aluno A
 * @param {Array<string>} imagesB - Data URLs do aluno B
 * @param {string} nameA
 * @param {string} nameB
 * @param {number} similarity - Similaridade por hash (0-100)
 * @returns {Promise<string>}
 */
export async function checkPrintPlagiarismWithAI(imagesA, imagesB, nameA, nameB, similarity) {
  const parts = [];

  parts.push({ text: `Prints do aluno "${nameA}":` });
  for (const imgUrl of imagesA.slice(0, 2)) {
    parts.push(imagePart(imgUrl));
  }

  parts.push({ text: `\nPrints do aluno "${nameB}":` });
  for (const imgUrl of imagesB.slice(0, 2)) {
    parts.push(imagePart(imgUrl));
  }

  parts.push({
    text: `\nSimilaridade por hash perceptual: ${similarity}%

Você é um professor verificando possível plágio entre os prints de dois alunos.

Analise e responda em português do Brasil:
1. **Probabilidade de plágio**: Alta, Média, Baixa ou Improvável
2. **Evidências**: Screenshots idênticos, mesmos erros visuais, layout copiado
3. **Conclusão**: Sua opinião final

Mantenha a resposta concisa (máximo 200 palavras).`
  });

  return await callAI(parts);
}

/**
 * Avalia um projeto React (Vite / CodeSandbox) de um aluno usando IA.
 * Não requer gabarito — faz análise direta do código.
 *
 * @param {object} options
 * @param {string} options.studentName - Nome do aluno
 * @param {Array<{relativePath: string, content: string, type: string}>} options.files - Arquivos do projeto
 * @returns {Promise<{nota: number|null, feedback: string, errors: Array<{file: string, line: number|null, message: string, severity: string}>}>}
 */
export async function evaluateMobileWithAI({ studentName, files }) {
  // Build code context: prioritize important files, limit total size
  const priorityOrder = ['app', 'component', 'style', 'util', 'config', 'other'];
  const sorted = [...files].sort((a, b) =>
    priorityOrder.indexOf(a.type) - priorityOrder.indexOf(b.type)
  );

  let codeContext = '';
  let fileCount = 0;
  const MAX_CHARS = 6000;
  const MAX_FILES = 8;

  for (const f of sorted) {
    if (fileCount >= MAX_FILES) break;
    const maxPerFile = Math.floor((MAX_CHARS - codeContext.length) / (MAX_FILES - fileCount));
    const content = f.content.substring(0, Math.max(800, maxPerFile));
    codeContext += `\n### ${f.relativePath} (${f.type})\n\`\`\`javascript\n${content}\n\`\`\`\n`;
    fileCount++;
    if (codeContext.length >= MAX_CHARS) break;
  }

  const prompt = `Você é um professor avaliando um projeto React (Vite) de um aluno.

## Projeto do aluno "${studentName}":
${codeContext}

## Instruções:
Analise o código React e forneça:

1. **NOTA**: Um número de 0 a 100 avaliando a qualidade geral do projeto
2. **FEEDBACK**: Avaliação detalhada em português do Brasil:
   - **Pontos positivos**: Boas práticas usadas (componentes separados, hooks, CSS modules, organização, etc.)
   - **Problemas encontrados**: Imports incorretos, componentes mal usados, lógica errada, falta de responsividade
   - **Estrutura do projeto**: Organização de arquivos, separação de responsabilidades
   - **Sugestões de melhoria**: Como o aluno pode melhorar o código
3. **ERROS**: Lista de erros/problemas específicos no formato JSON:

Responda EXATAMENTE neste formato:

NOTA: [número 0-100]

FEEDBACK:
[sua avaliação detalhada aqui]

ERRORS_JSON:
[{"file": "caminho/arquivo.js", "line": null, "message": "descrição do erro", "severity": "error|warning|info"}]

Seja construtivo e educativo. Foque em erros reais de React e JavaScript.
Mantenha o feedback conciso (máximo 400 palavras).`;

  const result = await callAI([{ text: prompt }]);

  // Parse nota
  const notaMatch = result.match(/NOTA:\s*(\d{1,3})/i);
  const nota = notaMatch ? Math.min(100, Math.max(0, parseInt(notaMatch[1], 10))) : null;

  // Parse feedback
  const feedbackMatch = result.match(/FEEDBACK:\s*([\s\S]*?)(?=ERRORS_JSON:|$)/i);
  const feedback = feedbackMatch ? feedbackMatch[1].trim() : result;

  // Parse errors
  let errors = [];
  const errorsMatch = result.match(/ERRORS_JSON:\s*(\[[\s\S]*?\])/i);
  if (errorsMatch) {
    try {
      errors = JSON.parse(errorsMatch[1]);
    } catch {
      // If JSON parse fails, try to extract manually
      errors = [];
    }
  }

  return { nota, feedback, errors };
}

