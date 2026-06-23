/**
 * Plagiarism Detection
 * ─────────────────────────────────────────────────────────────
 * Compara trabalhos de alunos ENTRE SI para detectar plágio.
 *
 * Critérios:
 *  1. Similaridade estrutural (Jaccard + LCS de tags)
 *  2. Erros em comum: tags HTML inválidas na mesma posição
 */

import { extractTagsDFS, extractRawTagsDFS, jaccard, lcsLength } from './htmlComparison';

// ─── Lista de tags HTML válidas ──────────────────────────────────────────────
const VALID_HTML_TAGS = new Set([
  'html', 'head', 'body', 'title', 'meta', 'link', 'style', 'script', 'noscript',
  'base', 'template', 'slot',
  'div', 'span', 'p', 'br', 'hr', 'wbr',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'a', 'img', 'picture', 'source', 'figure', 'figcaption',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'menu',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
  'form', 'input', 'button', 'select', 'option', 'optgroup', 'textarea', 'label',
  'fieldset', 'legend', 'datalist', 'output', 'progress', 'meter',
  'header', 'footer', 'nav', 'main', 'section', 'article', 'aside', 'details', 'summary',
  'dialog', 'data', 'time', 'mark', 'ruby', 'rt', 'rp',
  'strong', 'em', 'b', 'i', 'u', 's', 'small', 'sub', 'sup', 'del', 'ins',
  'abbr', 'dfn', 'code', 'pre', 'samp', 'kbd', 'var', 'cite', 'q', 'blockquote',
  'address', 'bdi', 'bdo',
  'iframe', 'embed', 'object', 'param', 'video', 'audio', 'track', 'map', 'area',
  'canvas', 'svg', 'math',
  'textarea', 'keygen',
  // SVG common
  'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path', 'text', 'tspan',
  'g', 'defs', 'use', 'symbol', 'linearGradient', 'radialGradient', 'stop',
  'clipPath', 'mask', 'pattern', 'image', 'foreignObject',
]);

/**
 * Detecta tags inválidas (não standard) em um HTML.
 * Retorna array de { tag, depth, position }
 */
export function findInvalidTags(html) {
  const rawTags = extractRawTagsDFS(html);
  return rawTags.filter(t => !VALID_HTML_TAGS.has(t.tag));
}

/**
 * Encontra erros em comum entre dois trabalhos:
 * tags inválidas que aparecem na mesma posição (ou posição próxima).
 */
export function findSharedErrors(htmlA, htmlB) {
  const errorsA = findInvalidTags(htmlA);
  const errorsB = findInvalidTags(htmlB);

  const shared = [];

  for (const errA of errorsA) {
    for (const errB of errorsB) {
      // Mesmo tag inválido na mesma profundidade e posição similar (±2)
      if (
        errA.tag === errB.tag &&
        errA.depth === errB.depth &&
        Math.abs(errA.position - errB.position) <= 2
      ) {
        shared.push({
          tag: errA.tag,
          depth: errA.depth,
          posA: errA.position,
          posB: errB.position,
        });
      }
    }
  }

  return shared;
}

/**
 * Calcula similaridade entre dois trabalhos de alunos.
 * Retorna score de 0-100.
 */
export function studentSimilarity(htmlA, htmlB) {
  const tagsA = extractTagsDFS(htmlA);
  const tagsB = extractTagsDFS(htmlB);
  const setA = new Set(tagsA);
  const setB = new Set(tagsB);

  // Jaccard de tags
  const tagSim = jaccard(setA, setB);

  // LCS de hierarquia
  const maxLen = Math.max(tagsA.length, tagsB.length);
  const lcsSim = maxLen === 0 ? 1 : lcsLength(tagsA, tagsB) / maxLen;

  return Math.round((tagSim * 0.4 + lcsSim * 0.6) * 100);
}

/**
 * Executa detecção de plágio entre TODOS os pares de alunos.
 *
 * @param {Array<{name, html}>} students - Lista de alunos com HTML
 * @param {number} threshold - Limiar de similaridade (0-100), default 80
 * @returns {Array<{studentA, studentB, similarity, sharedErrors, isSuspect}>}
 */
export function detectPlagiarism(students, threshold = 80) {
  const results = [];

  for (let i = 0; i < students.length; i++) {
    for (let j = i + 1; j < students.length; j++) {
      const a = students[i];
      const b = students[j];

      const similarity = studentSimilarity(a.html, b.html);
      const sharedErrors = findSharedErrors(a.html, b.html);

      // Suspeito se: alta similaridade OU erros em comum significativos
      const isSuspect = similarity >= threshold || sharedErrors.length >= 2;

      if (isSuspect || similarity >= threshold - 15) {
        results.push({
          studentA: a.name,
          studentB: b.name,
          indexA: i,
          indexB: j,
          similarity,
          sharedErrors,
          isSuspect,
        });
      }
    }
  }

  // Ordenar por similaridade desc
  results.sort((a, b) => b.similarity - a.similarity);
  return results;
}

/**
 * Conta quantas vezes um aluno aparece como suspeito.
 */
export function countPlagiarismAlerts(plagiarismResults, studentName) {
  return plagiarismResults.filter(
    r => r.isSuspect && (r.studentA === studentName || r.studentB === studentName)
  ).length;
}
