/**
 * Integração de IA
 * ─────────────────────────────────────────────────────────────
 * As chamadas passam pela Route Handler /api/ai, que repassa ao
 * Claude Code local (assinatura) ou ao OmniRoute. Nenhuma credencial
 * chega ao navegador. Usado para:
 *  1. Avaliação detalhada de trabalhos HTML/CSS/JS e React
 *  2. Avaliação visual de prints
 *  3. Verificação de plágio com IA
 *  4. Análise de integridade (código gerado por IA + plágio) — somente leitura
 */

/**
 * Nome do provedor padrão exibido na interface (definido em next.config.mjs).
 */
export const AI_MODEL_LABEL = process.env.AI_MODEL_LABEL || 'IA';

/**
 * Verifica se a IA está habilitada no servidor.
 */
export function isAIAvailable() {
  return process.env.AI_ENABLED === '1';
}

// ─── Provedor escolhido pelo usuário (vale para todos os avaliadores) ───
const PROVIDER_KEY = 'cachos_ai_provider';
export const AI_PROVIDER_EVENT = 'cachos-ai-provider-changed';

/** @returns {'claude'|'omniroute'|''} '' = padrão do servidor */
export function getAIProvider() {
  try {
    return window.localStorage.getItem(PROVIDER_KEY) || '';
  } catch {
    return '';
  }
}

export function setAIProvider(provider) {
  try {
    if (provider) window.localStorage.setItem(PROVIDER_KEY, provider);
    else window.localStorage.removeItem(PROVIDER_KEY);
  } catch { /* ignore */ }
  window.dispatchEvent(new Event(AI_PROVIDER_EVENT));
}

/** Provedores disponíveis no servidor. */
export async function fetchAIProviders() {
  const response = await fetch('/api/ai');
  if (!response.ok) throw new Error('Não foi possível consultar os provedores de IA');
  return response.json();
}

/**
 * Envia uma lista de parts à IA via /api/ai.
 * @param {Array<{text: string}|{image: string}>} parts - Texto ou imagem (data URL)
 * @param {{ system?: string }} [options]
 * @returns {Promise<string>}
 */
async function callAI(parts, { system } = {}) {
  const provider = typeof window !== 'undefined' ? getAIProvider() : '';
  const response = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ parts, system, provider: provider || undefined }),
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

// ─── Análise de integridade (IA + plágio) ───────────────────────────────

const READ_ONLY_SYSTEM = 'Você é um assistente que ajuda professores de programação a analisar trabalhos entregues por alunos. '
  + 'Você NUNCA reescreve, corrige, completa ou gera código, e não sugere alterações no trabalho: apenas analisa o que foi entregue e cita trechos que já existem. '
  + 'Responda em português do Brasil.';

const CODE_FILE = /\.(jsx?|tsx?|css|html?|json)$/i;
const SKIP_FILE = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|vite\.config\.[jt]s|eslint\.config\.[jt]s|\.eslintrc[^/]*)$/i;

/** Prefixa linhas com número para que a IA consiga citar "arquivo:linha". */
function numberLines(content, maxChars) {
  const text = content.length > maxChars ? content.slice(0, maxChars) + '\n/* ...arquivo truncado... */' : content;
  return text.split('\n').map((l, i) => `${String(i + 1).padStart(3, ' ')}| ${l}`).join('\n');
}

function buildProjectContext(files, { maxChars = 40000, maxPerFile = 8000 } = {}) {
  const priority = ['app', 'component', 'style', 'util', 'config', 'other'];
  const code = files
    .filter(f => !f.isBinary && CODE_FILE.test(f.relativePath) && !SKIP_FILE.test(f.relativePath))
    .sort((a, b) => priority.indexOf(a.type) - priority.indexOf(b.type));

  let out = '';
  const included = [];
  for (const f of code) {
    if (out.length >= maxChars) break;
    const budget = Math.min(maxPerFile, maxChars - out.length);
    if (budget < 400) break;
    out += `\n### ${f.relativePath}\n\`\`\`\n${numberLines(f.content || '', budget)}\n\`\`\`\n`;
    included.push(f.relativePath);
  }
  const omitted = code.length - included.length;
  return { text: out, included, omitted };
}

/** Extrai o primeiro objeto JSON de uma resposta (tolera ```json ... ```). */
function extractJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('A IA não devolveu JSON. Tente novamente.');
  return JSON.parse(text.slice(start, end + 1));
}

const PROBS = ['alta', 'media', 'baixa', 'improvavel', 'sem_dados'];
function normProb(value, fallback = 'sem_dados') {
  const v = String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_');
  return PROBS.includes(v) ? v : fallback;
}

/**
 * Analisa um projeto React de aluno procurando indícios de código gerado por IA
 * e de plágio (comparando com trechos de colegas apontados pela detecção automática).
 * Somente leitura: a IA recebe o código como texto e não altera nada.
 *
 * @param {object} options
 * @param {string} options.studentName
 * @param {Array} options.files - arquivos do aluno
 * @param {Array} [options.plagiarismPairs] - resultados de detectCodePlagiarism envolvendo o aluno
 * @param {Array} [options.students] - todos os alunos (para buscar o código dos colegas)
 */
export async function analyzeMobileIntegrity({ studentName, files, plagiarismPairs = [], students = [] }) {
  const project = buildProjectContext(files);
  if (project.included.length === 0) throw new Error('Nenhum arquivo de código para analisar neste projeto.');

  // Trechos dos colegas mais parecidos (até 3 colegas, 2 arquivos cada)
  const peers = [...plagiarismPairs].sort((a, b) => b.similarity - a.similarity).slice(0, 3);
  let peerText = '';
  for (const pair of peers) {
    const isA = pair.studentA === studentName;
    const otherName = isA ? pair.studentB : pair.studentA;
    const other = students.find(s => s.name === otherName);
    if (!other) continue;
    const matches = [...(pair.identicalFiles || []).map(m => ({ ...m, similarity: 100 })), ...(pair.fileMatches || [])]
      .slice(0, 2);
    peerText += `\n## Colega "${otherName}" — similaridade automática ${pair.similarity}%${pair.isSuspect ? ' (marcado como suspeito)' : ''}\n`;
    for (const m of matches) {
      const theirPath = isA ? m.fileB : m.fileA;
      const myPath = isA ? m.fileA : m.fileB;
      const content = other.files.find(f => f.relativePath === theirPath)?.content || '';
      peerText += `\n### ${theirPath} (parecido com ${myPath} do aluno, ${m.similarity}%)\n\`\`\`\n${numberLines(content, 3500)}\n\`\`\`\n`;
    }
  }

  const prompt = `Analise a INTEGRIDADE do projeto React (Vite) entregue pelo aluno "${studentName}".
Turma de curso técnico/iniciante. Código passado em aula e o template padrão do Vite são comuns a todos e NÃO contam como indício.

## Código do aluno (linhas numeradas)
${project.text}
${project.omitted > 0 ? `\n(${project.omitted} arquivo(s) de código omitidos por tamanho)\n` : ''}
${peerText ? `\n# Trechos de colegas com código parecido (detecção automática)\n${peerText}` : '\n(Nenhum colega com código parecido foi apontado pela detecção automática.)\n'}

## Tarefa 1 — Indícios de código gerado por IA
Procure sinais como: comentários muito didáticos ou explicando o óbvio; JSDoc/documentação em tudo; emojis em comentários ou console.log; recursos avançados incompatíveis com a turma; tratamento de erros e validações elaboradas sem necessidade; nomes e estrutura "perfeitos demais"; inconsistência forte de estilo entre arquivos (partes iniciantes e partes avançadas); textos e dados de exemplo típicos de IA. Nada disso é prova: estime a probabilidade.

## Tarefa 2 — Plágio
Compare com os trechos dos colegas (se houver). Indícios fortes: mesmos erros ou bugs, mesmos nomes incomuns, mesmos comentários, mesma ordem de código, diferenças só cosméticas (variáveis renomeadas, espaços). Se não houver trechos de colegas, use "sem_dados".

## Regras
- NÃO reescreva, corrija ou sugira código. Apenas cite trechos que já existem (até 120 caracteres).
- Use os números de linha mostrados à esquerda.

Responda SOMENTE com JSON válido, sem markdown, exatamente neste formato:
{"ia":{"probabilidade":"alta|media|baixa|improvavel","indice":0,"resumo":"","evidencias":[{"arquivo":"","linha":0,"trecho":"","motivo":""}]},"plagio":{"probabilidade":"alta|media|baixa|improvavel|sem_dados","resumo":"","evidencias":[{"outroAluno":"","arquivo":"","arquivoOutro":"","motivo":""}]},"conclusao":""}
"indice" vai de 0 (certamente humano) a 100 (certamente IA). Máximo de 6 evidências por tarefa.`;

  const raw = await callAI([{ text: prompt }], { system: READ_ONLY_SYSTEM });
  const data = extractJson(raw);

  const ia = data.ia || {};
  const plagio = data.plagio || {};
  return {
    ia: {
      probabilidade: normProb(ia.probabilidade, 'baixa'),
      indice: Math.max(0, Math.min(100, parseInt(ia.indice, 10) || 0)),
      resumo: String(ia.resumo || ''),
      evidencias: Array.isArray(ia.evidencias) ? ia.evidencias.slice(0, 8).map(e => ({
        arquivo: String(e.arquivo || ''),
        linha: Number.isFinite(Number(e.linha)) && Number(e.linha) > 0 ? Number(e.linha) : null,
        trecho: String(e.trecho || ''),
        motivo: String(e.motivo || ''),
      })) : [],
    },
    plagio: {
      probabilidade: normProb(plagio.probabilidade, peerText ? 'baixa' : 'sem_dados'),
      resumo: String(plagio.resumo || ''),
      evidencias: Array.isArray(plagio.evidencias) ? plagio.evidencias.slice(0, 8).map(e => ({
        outroAluno: String(e.outroAluno || ''),
        arquivo: String(e.arquivo || ''),
        arquivoOutro: String(e.arquivoOutro || ''),
        motivo: String(e.motivo || ''),
      })) : [],
    },
    conclusao: String(data.conclusao || ''),
    arquivosAnalisados: project.included,
    arquivosOmitidos: project.omitted,
    analisadoEm: new Date().toISOString(),
  };
}

