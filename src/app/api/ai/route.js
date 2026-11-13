/**
 * Proxy de IA
 * ─────────────────────────────────────────────────────────────
 * Dois provedores:
 *  - "claude":    Claude Code CLI local (assinatura Pro/Max, sem chave de API)
 *  - "omniroute": OmniRoute (gateway compatível com a API da OpenAI)
 *
 * GET  /api/ai → { providers: { claude: {available, label}, omniroute: {...} }, default }
 * POST /api/ai com { parts: [{ text } | { image: dataUrl }], system?, provider? }
 *      → { text, model, provider }
 *
 * Credenciais ficam só no servidor.
 */
import { runClaude, isClaudeCodeAvailable, CLAUDE_MODEL } from '@/lib/claudeCode';

const BASE_URL = (process.env.OMNIROUTE_BASE_URL || 'http://127.0.0.1:20128/v1').replace(/\/+$/, '');
const TEXT_MODEL = process.env.OMNIROUTE_MODEL || 'auto';
const VISION_MODEL = process.env.OMNIROUTE_VISION_MODEL || TEXT_MODEL;
const DEFAULT_PROVIDER = process.env.AI_PROVIDER === 'omniroute' ? 'omniroute' : 'claude';

export async function GET() {
  const claude = await isClaudeCodeAvailable();
  return Response.json({
    providers: {
      claude: { available: claude.available, label: `Claude (${CLAUDE_MODEL}) — assinatura`, version: claude.version },
      omniroute: { available: !!process.env.OMNIROUTE_API_KEY, label: `OmniRoute (${TEXT_MODEL})` },
    },
    default: DEFAULT_PROVIDER,
  });
}

export async function POST(request) {
  const { parts, system, provider: requested } = await request.json().catch(() => ({}));
  if (!Array.isArray(parts) || parts.length === 0) {
    return Response.json({ error: 'Envie { parts: [...] } com ao menos um item' }, { status: 400 });
  }
  const provider = requested === 'omniroute' || requested === 'claude' ? requested : DEFAULT_PROVIDER;

  if (provider === 'claude') {
    try {
      const text = await runClaude({ parts, system });
      return Response.json({ text, model: CLAUDE_MODEL, provider });
    } catch (err) {
      return Response.json({ error: err.message }, { status: 502 });
    }
  }

  return callOmniRoute(parts, system);
}

async function callOmniRoute(parts, system) {
  const apiKey = process.env.OMNIROUTE_API_KEY;
  if (!apiKey) {
    return Response.json({ error: 'OMNIROUTE_API_KEY não configurada no .env.local' }, { status: 500 });
  }

  // Só monta conteúdo multimodal quando há imagens; texto puro vai como string
  const hasImages = parts.some(p => p.image);
  const content = hasImages
    ? parts.map(p => (p.image
      ? { type: 'image_url', image_url: { url: p.image } }
      : { type: 'text', text: p.text || '' }))
    : parts.map(p => p.text || '').join('\n');

  const messages = [{ role: 'user', content }];
  if (system) messages.unshift({ role: 'system', content: system });

  let response;
  try {
    response = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: hasImages ? VISION_MODEL : TEXT_MODEL,
        messages,
        temperature: 0.3,
        max_tokens: 2048,
      }),
    });
  } catch (err) {
    return Response.json(
      { error: `OmniRoute inacessível em ${BASE_URL}: ${err.cause?.message || err.message}` },
      { status: 502 }
    );
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    return Response.json(
      { error: `OmniRoute ${response.status}: ${error?.error?.message || response.statusText}` },
      { status: 502 }
    );
  }

  const data = await response.json();
  const message = data.choices?.[0]?.message?.content;
  // Alguns provedores devolvem o conteúdo como array de partes
  const text = Array.isArray(message)
    ? message.map(p => p.text || '').join('')
    : message || '';

  return Response.json({ text, model: data.model || null, provider: 'omniroute' });
}
