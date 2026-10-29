/**
 * Proxy de IA → OmniRoute (gateway compatível com a API da OpenAI)
 * ─────────────────────────────────────────────────────────────
 * A chave do OmniRoute fica apenas no servidor. O navegador chama
 * POST /api/ai com { parts: [{ text } | { image: dataUrl }] }
 * e recebe { text, model }.
 */

const BASE_URL = (process.env.OMNIROUTE_BASE_URL || 'http://127.0.0.1:20128/v1').replace(/\/+$/, '');
const TEXT_MODEL = process.env.OMNIROUTE_MODEL || 'auto';
const VISION_MODEL = process.env.OMNIROUTE_VISION_MODEL || TEXT_MODEL;

export async function POST(request) {
  const apiKey = process.env.OMNIROUTE_API_KEY;
  if (!apiKey) {
    return Response.json({ error: 'OMNIROUTE_API_KEY não configurada no .env.local' }, { status: 500 });
  }

  const { parts } = await request.json().catch(() => ({}));
  if (!Array.isArray(parts) || parts.length === 0) {
    return Response.json({ error: 'Envie { parts: [...] } com ao menos um item' }, { status: 400 });
  }

  // Só monta conteúdo multimodal quando há imagens; texto puro vai como string
  const hasImages = parts.some(p => p.image);
  const content = hasImages
    ? parts.map(p => (p.image
      ? { type: 'image_url', image_url: { url: p.image } }
      : { type: 'text', text: p.text || '' }))
    : parts.map(p => p.text || '').join('\n');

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
        messages: [{ role: 'user', content }],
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

  return Response.json({ text, model: data.model || null });
}
