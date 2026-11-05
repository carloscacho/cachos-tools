/**
 * GET /api/youtube-title?id=<videoId>
 * ─────────────────────────────────────────────────────────────
 * Busca título e canal de um vídeo do YouTube via oEmbed (sem chave de API).
 * Fica no servidor para evitar problemas de CORS no navegador.
 */
export async function GET(request) {
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^[\w-]{11}$/.test(id)) {
    return Response.json({ error: 'ID de vídeo inválido' }, { status: 400 });
  }

  const videoUrl = `https://www.youtube.com/watch?v=${id}`;
  const oembedUrl = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(videoUrl)}`;

  try {
    const resp = await fetch(oembedUrl, { signal: AbortSignal.timeout(8000) });
    if (!resp.ok) {
      const notFound = [400, 401, 403, 404].includes(resp.status);
      return Response.json(
        { error: notFound ? 'Vídeo não encontrado, privado ou com incorporação desativada' : `YouTube respondeu ${resp.status}` },
        { status: notFound ? 404 : 502 }
      );
    }
    const data = await resp.json();
    return Response.json({ title: data.title || '', author: data.author_name || '' });
  } catch {
    return Response.json({ error: 'Não foi possível consultar o YouTube' }, { status: 502 });
  }
}
