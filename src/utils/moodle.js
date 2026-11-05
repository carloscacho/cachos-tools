/**
 * Extrai IDs de cursos do Moodle de um texto (URLs ou IDs, um por linha).
 */
export function extractCourseIds(text) {
  if (!text || !text.trim()) return [];
  const ids = [];

  for (const raw of text.split('\n')) {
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

/**
 * Limpa nomes de seção que vieram com o texto do cabeçalho do Moodle 4.x
 * (ex.: "Selecionar seção X Contrair Expandir X Destaque Editar ...") → "X".
 */
export function cleanSectionName(text) {
  let name = String(text || '').replace(/\s+/g, ' ').trim();
  const rep = name.match(/^Selecionar seção (.+?) Contrair Expandir \1(?: |$)/);
  if (rep) return rep[1];
  name = name.replace(/^Selecionar seção /, '');
  const cut = name.indexOf(' Contrair Expandir ');
  return cut > 0 ? name.slice(0, cut) : name;
}

/**
 * Valida o JSON gerado pelo Coletor de Seções.
 * @returns {{ courseId: string, courseName: string, sections: { number: number, name: string }[], savedAt: string }}
 */
export function parseSectionsPayload(text) {
  let data;
  try {
    data = JSON.parse(String(text || '').trim());
  } catch {
    throw new Error('Texto inválido. Cole exatamente o que o coletor copiou.');
  }
  if (!data || !Array.isArray(data.sections)) {
    throw new Error('Não encontrei a lista de seções no texto colado.');
  }
  const sections = data.sections
    .map(s => ({ number: parseInt(s.number, 10), name: cleanSectionName(s.name) }))
    .filter(s => !isNaN(s.number))
    .sort((a, b) => a.number - b.number);
  if (sections.length === 0) throw new Error('Nenhuma seção válida no texto colado.');

  return {
    courseId: String(data.courseId || ''),
    courseName: String(data.courseName || ''),
    sections,
    savedAt: new Date().toISOString(),
  };
}
