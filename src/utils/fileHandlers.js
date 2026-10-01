/**
 * File Handlers
 * ─────────────────────────────────────────────────────────────
 * Funções para leitura de arquivos e pastas do sistema.
 * Suporta HTML, CSS e JS.
 */

/** Extensões suportadas por tipo */
export const FILE_TYPES = {
  html: { extensions: ['.html', '.htm'], label: 'HTML', language: 'html' },
  css:  { extensions: ['.css'],          label: 'CSS',  language: 'css' },
  js:   { extensions: ['.js'],           label: 'JavaScript', language: 'javascript' },
};

/** Extensões de imagem suportadas */
export const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp'];

/** Regex para todos os tipos de código suportados */
const ALL_EXTENSIONS_RE = /\.(html?|css|js)$/i;

/** Regex para tipos de imagem */
const IMAGE_EXTENSIONS_RE = /\.(png|jpe?g|gif|webp|bmp)$/i;

/** Regex para documentos (para o avaliador de prints quando o aluno manda arquivo errado) */
const DOCUMENT_EXTENSIONS_RE = /\.(pdf|doc|docx|txt|rtf|odt)$/i;
const PRINT_FILES_RE = /\.(png|jpe?g|gif|webp|bmp|pdf|doc|docx|txt|rtf|odt)$/i;

/** Extensões de arquivos de texto para projetos React (Vite / CodeSandbox) */
const MOBILE_TEXT_RE = /\.(jsx?|tsx?|json|css|html?|md|txt|ya?ml|toml|env|gitignore|prettierrc|eslintrc|editorconfig|lock|svg|xml)$/i;

/** Extensões binárias para ignorar na coleta de arquivos mobile (excluindo imagens e fontes) */
const MOBILE_BINARY_RE = /\.(mp[34]|wav|ogg|aac|zip|tar|gz|rar|7z|pdf|doc|xls|ppt|exe|dll|so|dylib|db|sqlite)$/i;

/** Detecta o tipo de um arquivo pela extensão */
export function detectFileType(filename) {
  const lower = filename.toLowerCase();
  if (/\.(html?)$/i.test(lower)) return 'html';
  if (/\.css$/i.test(lower)) return 'css';
  if (/\.js$/i.test(lower)) return 'js';
  if (IMAGE_EXTENSIONS_RE.test(lower)) return 'image';
  return null;
}

/**
 * Lê um File e retorna seu conteúdo como string.
 */
export function readFileText(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = rej;
    fr.readAsText(file, 'UTF-8');
  });
}

/**
 * Detecta se File System Access API está disponível.
 */
export const hasFileSystemAccess = typeof window !== 'undefined' && 'showOpenFilePicker' in window;
export const hasDirectoryPicker = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

/**
 * Carrega arquivos da pasta do Moodle via File System Access API.
 * Coleta HTML, CSS e JS.
 * Estrutura esperada:
 *   raiz/
 *     Nome do Aluno/   ← subpasta = nome do aluno
 *       arquivo.html, estilo.css, script.js
 */
export async function collectStudentFiles(dirHandle, entries = [], studentName = null) {
  for await (const [name, handle] of dirHandle.entries()) {
    if (handle.kind === 'directory') {
      const subName = studentName ?? name;
      await collectStudentFiles(handle, entries, subName);
    } else if (handle.kind === 'file' && ALL_EXTENSIONS_RE.test(name)) {
      const file = await handle.getFile();
      const type = detectFileType(name);
      entries.push({ file, studentName: studentName ?? null, type });
    }
  }
  return entries;
}

/**
 * Extrai nome do aluno de um entry.
 */
export function extractStudentName(entry) {
  const { file, studentName } = entry;

  if (studentName) {
    // Moodle: "Nome Completo_12345_assignsubmission_file"
    const cleanedFolder = studentName
      .replace(/_\d+_.*$/, '')
      .replace(/[_-]/g, ' ')
      .trim();
    return cleanedFolder || studentName;
  }

  const rawName = file.name.replace(/\.(html?|css|js)$/i, '').replace(/[_-]/g, ' ');
  return rawName.charAt(0).toUpperCase() + rawName.slice(1);
}

/**
 * Normaliza FileList (fallback) para array de { file, studentName, type }.
 */
export function normalizeFileList(fileList) {
  const raw = Array.from(fileList).filter(f => ALL_EXTENSIONS_RE.test(f.name));
  return raw.map(f => {
    const parts = (f.webkitRelativePath || '').split('/');
    const studentName = parts.length >= 3 ? parts[1] : null;
    const type = detectFileType(f.name);
    return { file: f, studentName, type };
  });
}

/**
 * Agrupa entries por aluno, coletando cada tipo de arquivo.
 * Retorna Map<studentName, { html?: File, css?: File, js?: File }>
 */
export function groupFilesByStudent(entries) {
  const map = new Map();
  for (const entry of entries) {
    const name = extractStudentName(entry);
    if (!map.has(name)) {
      map.set(name, { name, files: {}, rawEntries: [] });
    }
    const student = map.get(name);
    student.files[entry.type] = entry.file;
    student.rawEntries.push(entry);
  }
  return map;
}

// ─── Image file handling ──────────────────────────────────────────────────────

/**
 * Lê um File e retorna como data URL (base64).
 */
export function readFileAsDataUrl(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = rej;
    fr.readAsDataURL(file);
  });
}

/**
 * Coleta arquivos de imagem de uma pasta via File System Access API.
 * Estrutura esperada:
 *   raiz/
 *     Nome do Aluno/   ← subpasta = nome do aluno
 *       print1.png, print2.jpg, ...
 *
 * @param {FileSystemDirectoryHandle} dirHandle
 * @param {Array} entries
 * @param {string|null} studentName
 * @returns {Promise<Array<{file: File, studentName: string|null, type: string}>>}
 */
export async function collectImageFiles(dirHandle, entries = [], studentName = null) {
  for await (const [name, handle] of dirHandle.entries()) {
    if (handle.kind === 'directory') {
      const subName = studentName ?? name;
      await collectImageFiles(handle, entries, subName);
    } else if (handle.kind === 'file' && PRINT_FILES_RE.test(name)) {
      const file = await handle.getFile();
      const type = IMAGE_EXTENSIONS_RE.test(name) ? 'image' : 'document';
      entries.push({ file, studentName: studentName ?? null, type });
    }
  }
  return entries;
}

/**
 * Agrupa entries de imagem por aluno.
 * Retorna Map<studentName, { name, files: File[] }>
 */
export function groupImagesByStudent(entries) {
  const map = new Map();
  for (const entry of entries) {
    const name = extractStudentName(entry);
    if (!map.has(name)) {
      map.set(name, { name, files: [] });
    }
    map.get(name).files.push(entry);
  }
  return map;
}

// ─── Mobile (React / Vite project) file handling ─────────────────────────────

/** Folders / files to skip when collecting mobile/React projects */
const MOBILE_SKIP = /^(node_modules|\.expo|\.git|__tests__|android|ios|\.bundle|dist|build|\.next|\.cache|\.vite)$/i;

/** Binary extensions to include as base64 (images + fonts needed for preview) */
const MOBILE_ASSET_RE = /\.(png|jpe?g|gif|webp|bmp|ico|svg|ttf|otf|woff2?|eot)$/i;

/**
 * Coleta arquivos de projetos React (Vite / CodeSandbox) de uma pasta.
 * Estrutura esperada:
 *   raiz/                          ← depth 0 (selecionada pelo usuário)
 *     NomeAluno/                   ← depth 1 (nome do aluno)
 *       PastaDoProjeto/            ← depth 2 (pasta do projeto vite)
 *         App.jsx, src/..          ← depth 3+ (arquivos e subpastas do projeto)
 *
 * Retorna [{ file, studentName, relativePath, isBinary }]
 */
export async function collectMobileFiles(dirHandle, entries = [], studentName = null, depth = 0, basePath = '') {
  for await (const [name, handle] of dirHandle.entries()) {
    if (MOBILE_SKIP.test(name)) continue;

    if (handle.kind === 'directory') {
      if (depth === 0) {
        // Root level → each subfolder is a student
        await collectMobileFiles(handle, entries, name, 1, '');
      } else {
        // Inside student folder (depth >= 1) → accumulate path
        const newPath = basePath ? `${basePath}/${name}` : name;
        await collectMobileFiles(handle, entries, studentName, depth + 1, newPath);
      }
    } else if (handle.kind === 'file' && !MOBILE_BINARY_RE.test(name)) {
      // Collect all files from depth >= 1 (inside student folder)
      if (depth >= 1) {
        const file = await handle.getFile();
        const relativePath = basePath ? `${basePath}/${name}` : name;
        const isBinary = MOBILE_ASSET_RE.test(name);
        entries.push({ file, studentName: studentName ?? null, relativePath, isBinary });
      }
    }
  }
  return entries;
}

/**
 * Classifica um arquivo de projeto React/Vite pelo caminho relativo.
 * Retorna: 'app' | 'component' | 'style' | 'config' | 'util' | 'asset' | 'data' | 'other'
 */
export function classifyMobileFile(relativePath) {
  const lower = relativePath.toLowerCase();
  const basename = lower.split('/').pop();

  // App entry points (React + Vite)
  if (/^(app|main)\.(jsx?|tsx?)$/.test(basename)) return 'app';
  if (/^index\.html$/.test(basename) && !lower.includes('/')) return 'app';

  // Config files (Vite + general)
  if (/^(package\.json|vite\.config\.(js|ts|mjs)|tsconfig\.json|jsconfig\.json|babel\.config\.js|postcss\.config\.(js|cjs|mjs)|tailwind\.config\.(js|ts|cjs|mjs)|\.eslintrc.*|\.prettierrc.*)$/.test(basename)) return 'config';
  if (/^(app\.json|metro\.config\.js|eas\.json)$/.test(basename)) return 'config';

  // Style files
  if (/\.(css|scss|sass|less)$/.test(basename)) return 'style';
  if (/style/i.test(basename) || lower.includes('/styles/') || lower.includes('/style/')) return 'style';

  // Component files
  if (lower.includes('/components/') || lower.includes('/component/') ||
      lower.includes('/screens/') || lower.includes('/screen/') ||
      lower.includes('/pages/') || lower.includes('/views/')) return 'component';

  // Utility files
  if (lower.includes('/utils/') || lower.includes('/util/') ||
      lower.includes('/helpers/') || lower.includes('/hooks/') ||
      lower.includes('/services/') || lower.includes('/api/') ||
      lower.includes('/lib/') || lower.includes('/context/') ||
      lower.includes('/contexts/') || lower.includes('/navigation/')) return 'util';

  // Asset files (includes public/ folder in Vite projects)
  if (lower.includes('/assets/') || lower.includes('/asset/') ||
      lower.includes('/images/') || lower.includes('/img/') ||
      lower.includes('/fonts/') || lower.includes('/public/')) return 'asset';
  if (MOBILE_ASSET_RE.test(basename)) return 'asset';

  // Database / data files
  if (lower.includes('/db/') || lower.includes('/data/') ||
      lower.includes('/database/')) return 'data';

  // Anything else
  return 'other';
}

/**
 * Agrupa entries de projeto React por aluno.
 * Retorna Map<studentName, { name, files: [{name, relativePath, file, type, isBinary}] }>
 */
export function groupMobileFilesByStudent(entries) {
  const map = new Map();
  for (const entry of entries) {
    const name = extractStudentName(entry);
    if (!map.has(name)) {
      map.set(name, { name, files: [] });
    }
    const type = classifyMobileFile(entry.relativePath);
    map.get(name).files.push({
      name: entry.file.name,
      relativePath: entry.relativePath,
      file: entry.file,
      type,
      isBinary: !!entry.isBinary,
    });
  }
  return map;
}

