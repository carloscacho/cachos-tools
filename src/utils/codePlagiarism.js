/**
 * Code Plagiarism Detection (projetos React / Vite)
 * ─────────────────────────────────────────────────────────────
 * Compara projetos de alunos ENTRE SI usando k-gramas de tokens (estilo MOSS).
 *
 * Critérios:
 *  1. Código normalizado: sem comentários/espaços, strings → S, números → N
 *     (trocar textos ou valores não esconde a cópia)
 *  2. Trechos presentes em muitos projetos (template do Vite, código dado em aula)
 *     são descartados antes da comparação
 *  3. Arquivos idênticos (após normalização) entre dois alunos
 */

const K = 10;                  // tokens por k-grama
const MIN_SHINGLES = 20;       // projetos menores que isso não são comparados
const MIN_IDENTICAL_TOKENS = 40;
const SOURCE_RE = /\.(jsx?|tsx?|css|scss|sass|less)$/i;
// Arquivos de entrada/boilerplate que quase nunca são escritos pelo aluno
const BOILERPLATE_RE = /(^|\/)(main|index)\.(jsx?|tsx?)$|(^|\/)vite-env\.d\.ts$|\.config\.(js|ts|mjs|cjs)$/i;

const TOKEN_RE = /`(?:\\[\s\S]|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\d+(?:\.\d+)?|[A-Za-z_$][\w$]*|[^\s\w]/g;

function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Remove comentários e quebra o código em tokens normalizados. */
export function tokenizeCode(code) {
  const stripped = String(code || '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/(^|[^:\\'"])\/\/.*$/gm, '$1');

  const tokens = stripped.match(TOKEN_RE) || [];
  return tokens.map(t => {
    const c = t[0];
    if (c === '"' || c === "'" || c === '`') return 'S';
    if (c >= '0' && c <= '9') return 'N';
    return t;
  });
}

function shingleSet(tokens) {
  const hashes = tokens.map(hashString);
  const set = new Set();
  for (let i = 0; i + K <= hashes.length; i++) {
    let h = 0;
    for (let j = 0; j < K; j++) h = (Math.imul(h, 31) + hashes[i + j]) >>> 0;
    set.add(h);
  }
  return set;
}

function intersectionSize(a, b) {
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  let n = 0;
  for (const h of small) if (big.has(h)) n++;
  return n;
}

/** Coeficiente de Dice (0-100). */
function dice(a, b) {
  if (a.size + b.size === 0) return 0;
  return Math.round((2 * intersectionSize(a, b) / (a.size + b.size)) * 100);
}

function buildProject(student) {
  const files = [];
  for (const f of student.files || []) {
    if (f.isBinary || !SOURCE_RE.test(f.relativePath)) continue;
    if (f.type === 'config' || BOILERPLATE_RE.test(f.relativePath)) continue;
    const tokens = tokenizeCode(f.content);
    if (tokens.length < K) continue;
    files.push({
      path: f.relativePath,
      tokenCount: tokens.length,
      fingerprint: hashString(tokens.join(' ')),
      shingles: shingleSet(tokens),
    });
  }
  return { name: student.name, files };
}

function filterCommon(set, isCommon) {
  const out = new Set();
  for (const h of set) if (!isCommon(h)) out.add(h);
  return out;
}

/** Para cada arquivo do aluno A, o arquivo mais parecido do aluno B. */
function matchFiles(projA, projB) {
  const matches = [];
  for (const fa of projA.files) {
    if (fa.own.size < 5) continue;
    let best = null;
    for (const fb of projB.files) {
      if (fb.own.size < 5) continue;
      const sim = dice(fa.own, fb.own);
      if (!best || sim > best.similarity) best = { fileA: fa.path, fileB: fb.path, similarity: sim };
    }
    if (best && best.similarity >= 40) matches.push(best);
  }
  return matches.sort((a, b) => b.similarity - a.similarity).slice(0, 8);
}

/**
 * Executa detecção de plágio entre TODOS os pares de projetos.
 *
 * @param {Array<{name, files}>} students - Projetos carregados pelo MobileContext
 * @param {number} threshold - Limiar de similaridade (0-100), default 60
 * @returns {Array<{studentA, studentB, similarity, identicalFiles, fileMatches, isSuspect}>}
 */
export function detectCodePlagiarism(students, threshold = 60) {
  const projects = students.map(buildProject);
  const n = projects.length;

  // Frequência de cada k-grama / arquivo entre os projetos
  const shingleDf = new Map();
  const fileDf = new Map();
  for (const p of projects) {
    const seen = new Set();
    const seenFiles = new Set();
    for (const f of p.files) {
      for (const h of f.shingles) seen.add(h);
      seenFiles.add(f.fingerprint);
    }
    for (const h of seen) shingleDf.set(h, (shingleDf.get(h) || 0) + 1);
    for (const fp of seenFiles) fileDf.set(fp, (fileDf.get(fp) || 0) + 1);
  }

  // Comum = aparece em muitos projetos → template / código da aula
  const commonLimit = Math.max(3, Math.ceil(n * 0.4));
  const isCommon = h => shingleDf.get(h) >= commonLimit;

  for (const p of projects) {
    p.own = new Set();
    for (const f of p.files) {
      f.own = filterCommon(f.shingles, isCommon);
      for (const h of f.own) p.own.add(h);
    }
  }

  const results = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = projects[i];
      const b = projects[j];
      if (a.own.size < MIN_SHINGLES || b.own.size < MIN_SHINGLES) continue;

      const similarity = dice(a.own, b.own);

      const identicalFiles = [];
      for (const fa of a.files) {
        if (fa.tokenCount < MIN_IDENTICAL_TOKENS || fileDf.get(fa.fingerprint) >= commonLimit) continue;
        const fb = b.files.find(f => f.fingerprint === fa.fingerprint);
        if (fb) identicalFiles.push({ fileA: fa.path, fileB: fb.path });
      }

      const isSuspect = similarity >= threshold || identicalFiles.length > 0;

      if (isSuspect || similarity >= threshold - 20) {
        results.push({
          studentA: a.name,
          studentB: b.name,
          similarity,
          identicalFiles,
          fileMatches: matchFiles(a, b),
          isSuspect,
        });
      }
    }
  }

  results.sort((a, b) => b.similarity - a.similarity);
  return results;
}
