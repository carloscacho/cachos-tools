/**
 * Claude via Claude Code CLI (modo headless `claude -p`)
 * ─────────────────────────────────────────────────────────────
 * Usa o login do Claude Code desta máquina (assinatura Pro/Max), sem chave de API.
 * Só funciona com o servidor Next rodando no mesmo computador em que você fez
 * login no `claude`. Uso pessoal: o consumo entra nos limites da sua assinatura.
 *
 * Segurança: todas as ferramentas do Claude Code ficam desligadas (`--tools ""`),
 * sem MCP, sem settings/hooks e com cwd numa pasta temporária vazia. O modelo só
 * recebe texto/imagens pelo stdin e devolve texto — não lê nem altera arquivos.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import os from 'node:os';

const BIN = process.env.CLAUDE_BIN || 'claude';
const MODEL = process.env.CLAUDE_MODEL || 'sonnet';
const TIMEOUT_MS = Number(process.env.CLAUDE_TIMEOUT_MS) || 240_000;
const MAX_CONCURRENT = Number(process.env.CLAUDE_MAX_CONCURRENT) || 2;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

// Pasta vazia fora do projeto. Calculada em tempo de execução (por concatenação)
// para o rastreador de arquivos do Next não tentar incluir o disco no build.
function workdir() {
  const sep = process.platform === 'win32' ? '\\' : '/';
  const dir = os.tmpdir().replace(/[\\/]+$/, '') + sep + 'cachos-tools-claude';
  mkdirSync(dir, { recursive: true });
  return dir;
}

// Fila simples para não abrir dezenas de processos `claude` ao mesmo tempo
let running = 0;
const queue = [];
function acquire() {
  if (running < MAX_CONCURRENT) { running++; return Promise.resolve(); }
  return new Promise(resolve => queue.push(resolve));
}
function release() {
  const next = queue.shift();
  if (next) next();
  else running--;
}

/** Ambiente do processo filho sem credenciais de API, para forçar o login da assinatura. */
function childEnv() {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  delete env.ANTHROPIC_BASE_URL;
  return env;
}

function toContentBlock(part) {
  if (!part.image) return { type: 'text', text: part.text || '' };
  const m = /^data:([^;]+);base64,(.+)$/.exec(part.image);
  if (!m) throw new Error('Imagem inválida (esperado data URL base64)');
  const mediaType = m[1] === 'image/jpg' ? 'image/jpeg' : m[1];
  if (!IMAGE_TYPES.includes(mediaType)) throw new Error(`Formato de imagem não suportado pelo Claude: ${m[1]}`);
  return { type: 'image', source: { type: 'base64', media_type: mediaType, data: m[2] } };
}

function spawnClaude(args, input, timeoutMs) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(BIN, args, { cwd: workdir(), env: childEnv(), windowsHide: true });
    } catch (err) {
      reject(err);
      return;
    }

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Claude não respondeu em ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);

    child.stdout.on('data', d => { stdout += d; });
    child.stderr.on('data', d => { stderr += d; });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err.code === 'ENOENT'
        ? new Error('Claude Code não encontrado. Instale o Claude Code e faça login rodando "claude" no terminal (ou defina CLAUDE_BIN no .env.local).')
        : err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });

    if (input != null) child.stdin.end(input);
  });
}

/** Verifica se o CLI existe (resultado em cache por 1 minuto). */
let availabilityCache = null;
export async function isClaudeCodeAvailable() {
  if (availabilityCache && Date.now() - availabilityCache.at < 60_000) return availabilityCache.value;
  let value = { available: false, version: null };
  try {
    const { code, stdout } = await spawnClaude(['--version'], null, 15_000);
    if (code === 0) value = { available: true, version: stdout.trim() };
  } catch { /* indisponível */ }
  availabilityCache = { at: Date.now(), value };
  return value;
}

export const CLAUDE_MODEL = MODEL;

/**
 * Envia as parts (texto/imagens) ao Claude e devolve o texto da resposta.
 * @param {{ parts: Array<{text?: string, image?: string}>, system?: string }} options
 */
export async function runClaude({ parts, system }) {
  const message = {
    type: 'user',
    message: { role: 'user', content: parts.map(toContentBlock) },
  };

  const args = [
    '-p',
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--verbose',
    '--tools', '',
    '--strict-mcp-config',
    '--setting-sources', '',
    '--no-session-persistence',
    '--model', MODEL,
  ];
  if (system) args.push('--system-prompt', system);

  await acquire();
  let out;
  try {
    out = await spawnClaude(args, JSON.stringify(message) + '\n', TIMEOUT_MS);
  } finally {
    release();
  }

  let result = null;
  for (const line of out.stdout.split('\n')) {
    if (!line.includes('"type":"result"')) continue;
    try { result = JSON.parse(line); } catch { /* linha parcial */ }
  }

  if (!result) {
    const detail = (out.stderr || out.stdout).trim().split('\n').slice(-3).join(' ');
    throw new Error(`Claude Code falhou (código ${out.code}). ${detail || 'Rode "claude" no terminal para verificar o login.'}`);
  }
  if (result.is_error) {
    throw new Error(`Claude: ${result.result || result.subtype || 'erro desconhecido'}`);
  }
  return String(result.result || '');
}
