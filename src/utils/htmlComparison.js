/**
 * Code Comparison Utilities
 * ─────────────────────────────────────────────────────────────
 * Compara arquivos HTML, CSS e JS usando múltiplas dimensões.
 *
 * Prioridade de foco: JS > CSS > HTML
 * Se o aluno tem JS → foco no JS
 * Se o aluno tem CSS (sem JS) → foco no CSS
 * Se só tem HTML → foco no HTML
 *
 * HTML: Tags (50%) + DOM Hierarquia (40%) + Texto (10%)
 * CSS:  Seletores (40%) + Propriedades (40%) + Valores (20%)
 * JS:   Estrutura (40%) + Funções/Variáveis (35%) + Lógica (25%)
 */

/**
 * Mapa de normalização de tags equivalentes.
 */
const TAG_EQUIV = {
  h1: 'heading', h2: 'heading', h3: 'heading',
  h4: 'heading', h5: 'heading', h6: 'heading',
  b: 'bold', strong: 'bold',
  i: 'italic', em: 'italic',
  ul: 'list', ol: 'list',
  a: 'a',
};

/** Normaliza uma tag para seu canônico de equivalência. */
export function normalizeTag(tag) {
  return TAG_EQUIV[tag] ?? tag;
}

/**
 * Extrai todas as tags em ordem de profundidade (DFS),
 * já normalizadas para seus grupos equivalentes.
 */
export function extractTagsDFS(html) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const tags = [];
  function walk(node) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      tags.push(normalizeTag(node.tagName.toLowerCase()));
      for (const child of node.children) walk(child);
    }
  }
  walk(doc.documentElement);
  return tags;
}

/**
 * Extrai todas as tags RAW (sem normalização) em DFS,
 * com informação de profundidade e posição.
 */
export function extractRawTagsDFS(html) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const tags = [];
  let position = 0;
  function walk(node, depth) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      tags.push({
        tag: node.tagName.toLowerCase(),
        depth,
        position: position++,
      });
      for (const child of node.children) walk(child, depth + 1);
    }
  }
  walk(doc.documentElement, 0);
  return tags;
}

/** Extrai o conjunto de tags únicas de um HTML. */
export function extractTagSet(html) {
  return new Set(extractTagsDFS(html));
}

/** Similaridade de Jaccard entre dois conjuntos. */
export function jaccard(setA, setB) {
  const union = new Set([...setA, ...setB]);
  if (union.size === 0) return 1;
  let inter = 0;
  for (const el of setA) if (setB.has(el)) inter++;
  return inter / union.size;
}

/** Similaridade de Jaccard entre dois arrays de tokens (palavras). */
export function jaccardTokens(textA, textB) {
  const tok = t => new Set(t.toLowerCase().split(/\s+/).filter(Boolean));
  return jaccard(tok(textA), tok(textB));
}

/**
 * Comprimento do maior subsequência comum (LCS) entre dois arrays.
 * Usa versão otimizada (memória O(n)).
 */
export function lcsLength(a, b) {
  const m = a.length, n = b.length;
  let prev = new Array(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    const curr = new Array(n + 1).fill(0);
    for (let j = 1; j <= n; j++) {
      curr[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], curr[j - 1]);
    }
    prev = curr;
  }
  return prev[n];
}

/** Similaridade DOM baseada em LCS sobre a sequência de tags. */
export function domSimilarity(htmlA, htmlB) {
  const a = extractTagsDFS(htmlA);
  const b = extractTagsDFS(htmlB);
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return lcsLength(a, b) / maxLen;
}

/** Extrai todo o texto visível de um HTML. */
export function extractText(html) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  return doc.body ? doc.body.innerText || doc.body.textContent || '' : '';
}

/**
 * Calcula os scores nas 3 dimensões HTML e retorna o score final.
 * @returns {{ tags, dom, text, final }}
 */
export function compareHTML(gabHtml, studHtml) {
  const gabTags = extractTagSet(gabHtml);
  const studTags = extractTagSet(studHtml);

  const tags = jaccard(gabTags, studTags);
  const dom = domSimilarity(gabHtml, studHtml);
  const text = jaccardTokens(extractText(gabHtml), extractText(studHtml));

  const final = tags * 0.50 + dom * 0.40 + text * 0.10;

  return {
    tags: Math.round(tags * 100),
    dom: Math.round(dom * 100),
    text: Math.round(text * 100),
    final: Math.round(final * 100),
  };
}

// ─────────────────────────────────────────────────────────────
// CSS Comparison
// ─────────────────────────────────────────────────────────────

/**
 * Extrai seletores CSS de um código CSS.
 * Ex: "body { ... } .header { ... }" → ["body", ".header"]
 */
function extractCSSSelectors(css) {
  const selectors = [];
  // Match selectors before { blocks
  const re = /([^{}@]+)\s*\{/g;
  let m;
  while ((m = re.exec(css)) !== null) {
    // Split multiple selectors (e.g. "h1, h2")
    const parts = m[1].split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    selectors.push(...parts);
  }
  return selectors;
}

/**
 * Extrai propriedades CSS (nome da propriedade).
 * Ex: "color: red; font-size: 16px;" → ["color", "font-size"]
 */
function extractCSSProperties(css) {
  const props = [];
  const re = /([a-z-]+)\s*:/gi;
  let m;
  while ((m = re.exec(css)) !== null) {
    props.push(m[1].toLowerCase());
  }
  return props;
}

/**
 * Extrai pares propriedade:valor de CSS.
 * Ex: "color: red;" → ["color:red"]
 */
function extractCSSPropValues(css) {
  const pairs = [];
  const re = /([a-z-]+)\s*:\s*([^;{}]+)/gi;
  let m;
  while ((m = re.exec(css)) !== null) {
    pairs.push(`${m[1].toLowerCase()}:${m[2].trim().toLowerCase()}`);
  }
  return pairs;
}

/**
 * Compara dois arquivos CSS.
 * Dimensões:
 *  - Seletores (40%): Jaccard dos seletores
 *  - Propriedades (40%): Jaccard das propriedades usadas
 *  - Valores (20%): Jaccard dos pares propriedade:valor
 * @returns {{ selectors, properties, values, final }}
 */
export function compareCSS(gabCSS, studCSS) {
  const gabSel = new Set(extractCSSSelectors(gabCSS));
  const studSel = new Set(extractCSSSelectors(studCSS));
  const selectors = jaccard(gabSel, studSel);

  const gabProps = new Set(extractCSSProperties(gabCSS));
  const studProps = new Set(extractCSSProperties(studCSS));
  const properties = jaccard(gabProps, studProps);

  const gabVals = new Set(extractCSSPropValues(gabCSS));
  const studVals = new Set(extractCSSPropValues(studCSS));
  const values = jaccard(gabVals, studVals);

  const final = selectors * 0.40 + properties * 0.40 + values * 0.20;

  return {
    selectors: Math.round(selectors * 100),
    properties: Math.round(properties * 100),
    values: Math.round(values * 100),
    final: Math.round(final * 100),
  };
}

// ─────────────────────────────────────────────────────────────
// JavaScript Comparison
// ─────────────────────────────────────────────────────────────

/**
 * Extrai tokens de estrutura JS (palavras-chave de controle de fluxo).
 */
function extractJSStructure(js) {
  const keywords = [
    'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break',
    'continue', 'return', 'try', 'catch', 'finally', 'throw',
    'class', 'extends', 'new', 'import', 'export', 'default',
    'async', 'await', 'yield', 'const', 'let', 'var',
  ];
  const tokens = [];
  // Remove strings and comments to avoid false matches
  const clean = js
    .replace(/\/\/.*$/gm, '')           // line comments
    .replace(/\/\*[\s\S]*?\*\//g, '')    // block comments
    .replace(/'[^']*'/g, '""')           // single-quoted strings
    .replace(/"[^"]*"/g, '""')           // double-quoted strings
    .replace(/`[^`]*`/g, '""');          // template literals

  for (const kw of keywords) {
    const re = new RegExp(`\\b${kw}\\b`, 'g');
    let m;
    while ((m = re.exec(clean)) !== null) {
      tokens.push(kw);
    }
  }
  return tokens;
}

/**
 * Extrai nomes de funções e variáveis de JS.
 */
function extractJSIdentifiers(js) {
  const ids = new Set();
  // Remove comments and strings
  const clean = js
    .replace(/\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/'[^']*'/g, '""')
    .replace(/"[^"]*"/g, '""')
    .replace(/`[^`]*`/g, '""');

  // Function declarations: function name(
  const fnRe = /function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/g;
  let m;
  while ((m = fnRe.exec(clean)) !== null) ids.add(m[1]);

  // Arrow functions: const name =
  const arrowRe = /(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*(?:\(|[a-zA-Z_$])/g;
  while ((m = arrowRe.exec(clean)) !== null) ids.add(m[1]);

  // Variable declarations
  const varRe = /(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/g;
  while ((m = varRe.exec(clean)) !== null) ids.add(m[1]);

  // Method calls: .methodName(
  const methodRe = /\.([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/g;
  while ((m = methodRe.exec(clean)) !== null) ids.add(m[1]);

  // DOM methods: document.querySelector, getElementById, addEventListener, etc.
  const domRe = /(?:document|window)\s*\.\s*([a-zA-Z_$][a-zA-Z0-9_$]*)/g;
  while ((m = domRe.exec(clean)) !== null) ids.add(m[1]);

  return ids;
}

/**
 * Extrai padrões lógicos de JS (chamadas de API, event listeners, etc.)
 */
function extractJSPatterns(js) {
  const patterns = new Set();
  const clean = js
    .replace(/\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/'[^']*'/g, '""')
    .replace(/"[^"]*"/g, '""')
    .replace(/`[^`]*`/g, '""');

  // DOM manipulation patterns
  if (/document\.getElementById/i.test(clean)) patterns.add('getElementById');
  if (/document\.querySelector/i.test(clean)) patterns.add('querySelector');
  if (/document\.querySelectorAll/i.test(clean)) patterns.add('querySelectorAll');
  if (/document\.createElement/i.test(clean)) patterns.add('createElement');
  if (/\.addEventListener/i.test(clean)) patterns.add('addEventListener');
  if (/\.removeEventListener/i.test(clean)) patterns.add('removeEventListener');
  if (/\.innerHTML/i.test(clean)) patterns.add('innerHTML');
  if (/\.textContent/i.test(clean)) patterns.add('textContent');
  if (/\.classList/i.test(clean)) patterns.add('classList');
  if (/\.style\./i.test(clean)) patterns.add('styleManipulation');
  if (/\.appendChild/i.test(clean)) patterns.add('appendChild');
  if (/\.removeChild/i.test(clean)) patterns.add('removeChild');
  if (/\.setAttribute/i.test(clean)) patterns.add('setAttribute');
  if (/\.getAttribute/i.test(clean)) patterns.add('getAttribute');

  // Event types
  const eventRe = /addEventListener\s*\(\s*['"](\w+)['"]/g;
  let m;
  while ((m = eventRe.exec(clean)) !== null) patterns.add(`event:${m[1]}`);

  // Control flow patterns
  if (/\bfor\s*\(/i.test(clean)) patterns.add('forLoop');
  if (/\bwhile\s*\(/i.test(clean)) patterns.add('whileLoop');
  if (/\.forEach/i.test(clean)) patterns.add('forEach');
  if (/\.map\s*\(/i.test(clean)) patterns.add('map');
  if (/\.filter\s*\(/i.test(clean)) patterns.add('filter');
  if (/\.reduce\s*\(/i.test(clean)) patterns.add('reduce');
  if (/\basync\b/i.test(clean)) patterns.add('async');
  if (/\bawait\b/i.test(clean)) patterns.add('await');
  if (/\bfetch\s*\(/i.test(clean)) patterns.add('fetch');
  if (/\bPromise\b/i.test(clean)) patterns.add('Promise');

  // Console
  if (/console\.\w+/i.test(clean)) patterns.add('console');

  return patterns;
}

/**
 * Compara dois arquivos JavaScript.
 * Dimensões:
 *  - Estrutura (40%): Jaccard dos tokens de estrutura
 *  - Identificadores (35%): Jaccard de funções/variáveis
 *  - Padrões/Lógica (25%): Jaccard dos padrões de API/DOM
 * @returns {{ structure, identifiers, patterns, final }}
 */
export function compareJS(gabJS, studJS) {
  const gabStruct = new Set(extractJSStructure(gabJS));
  const studStruct = new Set(extractJSStructure(studJS));
  const structure = jaccard(gabStruct, studStruct);

  const gabIds = extractJSIdentifiers(gabJS);
  const studIds = extractJSIdentifiers(studJS);
  const identifiers = jaccard(gabIds, studIds);

  const gabPat = extractJSPatterns(gabJS);
  const studPat = extractJSPatterns(studJS);
  const patterns = jaccard(gabPat, studPat);

  const final = structure * 0.40 + identifiers * 0.35 + patterns * 0.25;

  return {
    structure: Math.round(structure * 100),
    identifiers: Math.round(identifiers * 100),
    patterns: Math.round(patterns * 100),
    final: Math.round(final * 100),
  };
}

// ─────────────────────────────────────────────────────────────
// Unified Comparison (with priority: JS > CSS > HTML)
// ─────────────────────────────────────────────────────────────

/**
 * Determina qual é o tipo de foco baseado nos arquivos disponíveis.
 * Prioridade: JS > CSS > HTML
 */
export function determineFocusType(hasHTML, hasCSS, hasJS) {
  if (hasJS) return 'js';
  if (hasCSS) return 'css';
  return 'html';
}

/**
 * Rótulos das dimensões de score por tipo.
 */
export const SCORE_LABELS = {
  html: {
    type: 'HTML',
    dim1: { key: 'tags', label: 'Tags', weight: '×0.5', color: '#6366f1' },
    dim2: { key: 'dom', label: 'Hierarquia', weight: '×0.4', color: '#22d3ee' },
    dim3: { key: 'text', label: 'Texto', weight: '×0.1', color: '#10b981' },
  },
  css: {
    type: 'CSS',
    dim1: { key: 'selectors', label: 'Seletores', weight: '×0.4', color: '#6366f1' },
    dim2: { key: 'properties', label: 'Propriedades', weight: '×0.4', color: '#22d3ee' },
    dim3: { key: 'values', label: 'Valores', weight: '×0.2', color: '#10b981' },
  },
  js: {
    type: 'JavaScript',
    dim1: { key: 'structure', label: 'Estrutura', weight: '×0.4', color: '#6366f1' },
    dim2: { key: 'identifiers', label: 'Funções/Vars', weight: '×0.35', color: '#22d3ee' },
    dim3: { key: 'patterns', label: 'Padrões', weight: '×0.25', color: '#10b981' },
  },
};

/**
 * Compara o código de um aluno com o gabarito, priorizando o tipo mais avançado.
 *
 * Retorna:
 * {
 *   focusType: 'html' | 'css' | 'js',
 *   dim1, dim2, dim3,  ← scores das 3 dimensões (0-100)
 *   final,             ← score final ponderado (0-100)
 *   htmlScores?,       ← scores HTML (se disponível, para referência)
 *   cssScores?,        ← scores CSS (se disponível, para referência)
 *   jsScores?,         ← scores JS (se disponível, para referência)
 * }
 */
export function compareCode(gabarito, student) {
  const { html: gabHTML, css: gabCSS, js: gabJS } = gabarito;
  const { html: studHTML, css: studCSS, js: studJS } = student;

  let htmlScores = null, cssScores = null, jsScores = null;

  // Calculate HTML scores if both have HTML
  if (gabHTML && studHTML) {
    const raw = compareHTML(gabHTML, studHTML);
    htmlScores = { tags: raw.tags, dom: raw.dom, text: raw.text, final: raw.final };
  }

  // Calculate CSS scores if both have CSS
  if (gabCSS && studCSS) {
    const raw = compareCSS(gabCSS, studCSS);
    cssScores = { selectors: raw.selectors, properties: raw.properties, values: raw.values, final: raw.final };
  }

  // Calculate JS scores if both have JS
  if (gabJS && studJS) {
    const raw = compareJS(gabJS, studJS);
    jsScores = { structure: raw.structure, identifiers: raw.identifiers, patterns: raw.patterns, final: raw.final };
  }

  // Determine focus type based on what's available
  const focusType = determineFocusType(
    !!(gabHTML && studHTML),
    !!(gabCSS && studCSS),
    !!(gabJS && studJS),
  );

  // Build the final scores based on focus type
  let dim1 = 0, dim2 = 0, dim3 = 0, final = 0;

  if (focusType === 'js' && jsScores) {
    dim1 = jsScores.structure;
    dim2 = jsScores.identifiers;
    dim3 = jsScores.patterns;
    final = jsScores.final;
  } else if (focusType === 'css' && cssScores) {
    dim1 = cssScores.selectors;
    dim2 = cssScores.properties;
    dim3 = cssScores.values;
    final = cssScores.final;
  } else if (htmlScores) {
    dim1 = htmlScores.tags;
    dim2 = htmlScores.dom;
    dim3 = htmlScores.text;
    final = htmlScores.final;
  }

  return {
    focusType,
    dim1, dim2, dim3,
    final,
    htmlScores,
    cssScores,
    jsScores,
  };
}

/** Conceito baseado no score. */
export function getConcept(score) {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

/** Cor do conceito. */
export function getConceptColor(concept) {
  return { A: '#10b981', B: '#22d3ee', C: '#f59e0b', D: '#f97316', F: '#f43f5e' }[concept] || '#6366f1';
}

/** Cor do score. */
export function getScoreColor(score) {
  if (score >= 75) return '#10b981';
  if (score >= 50) return '#f59e0b';
  return '#f43f5e';
}

/**
 * Diff de linhas entre dois textos (LCS-based).
 * Retorna array de { type: 'equal'|'add'|'remove', line: string }
 */
export function diffLines(aLines, bLines) {
  const m = aLines.length, n = bLines.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = aLines[i - 1] === bLines[j - 1]
        ? dp[i - 1][j - 1] + 1
        : Math.max(dp[i - 1][j], dp[i][j - 1]);

  const ops = [];
  let i = m, j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && aLines[i - 1] === bLines[j - 1]) {
      ops.push({ type: 'equal', line: aLines[i - 1] }); i--; j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      ops.push({ type: 'add', line: bLines[j - 1] }); j--;
    } else {
      ops.push({ type: 'remove', line: aLines[i - 1] }); i--;
    }
  }
  ops.reverse();
  return ops;
}

/** Conta ocorrências de cada elemento em um array. */
export function countOcc(arr) {
  return arr.reduce((m, t) => { m[t] = (m[t] || 0) + 1; return m; }, {});
}

/** Escape HTML. */
export function escHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
