/**
 * Extrai IDs de cursos do Moodle de um texto (URLs ou IDs, um por linha).
 */
export function extractCourseIds(text) {
  if (!text || !String(text).trim()) return [];
  const ids = [];

  for (const raw of String(text).split('\n')) {
    const line = raw.trim();
    if (!line) continue;

    const urlMatch = line.match(/[?&]id=(\d+)/);
    if (urlMatch) { ids.push(urlMatch[1]); continue; }

    const numMatch = line.match(/^(\d+)$/);
    if (numMatch) { ids.push(numMatch[1]); continue; }

    const anyNum = line.match(/(\d{3,})/);
    if (anyNum) ids.push(anyNum[1]);
  }

  return [...new Set(ids)];
}

/** Extrai classe_ids do Acadêmico (links /diario/XXXX ou IDs, um por linha). */
export function extractClasseIds(text) {
  const ids = [];
  for (const line of String(text || '').split('\n')) {
    const match = line.match(/diario\/(\d+)/) || line.match(/^\s*(\d+)\s*$/);
    if (match) ids.push(match[1]);
  }
  return [...new Set(ids)];
}

/** ID do curso a partir da URL de uma página do Moodle (course/view.php?id=...). */
export function courseIdFromUrl(url) {
  try {
    const u = new URL(url);
    if (u.pathname.endsWith('/course/view.php')) return u.searchParams.get('id') || '';
    return u.searchParams.get('course') || '';
  } catch {
    return '';
  }
}

/** classe_id a partir de uma URL do Acadêmico (/diario/XXXX/...). */
export function classeIdFromUrl(url) {
  const match = String(url || '').match(/diario\/(\d+)/);
  return match ? match[1] : '';
}
