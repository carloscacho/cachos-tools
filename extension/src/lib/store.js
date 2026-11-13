/**
 * Armazenamento compartilhado entre as ferramentas (chrome.storage.local).
 *
 * Chaves usadas:
 *  targetCourses   string  — cursos de destino do Moodle (URLs/IDs, um por linha)
 *  courseGroups    [{ id, name, courses: string[], createdAt }]
 *  sections        { courseId, courseName, sections: [{ number, name }], savedAt }
 *  moodleGrades    { headers: string[], data: string[][], timestamp, url }
 *  academicoGroups [{ id, name, classes: string[], createdAt }]
 *  avaliacoes      [{ classe_id, descricao, etapa_avaliacao_id, tipo_avaliacao_id, data_avaliacao, valor, metodo_calculo, peso }]
 *  plano           { rows: [{ mes, periodo, numAulas, observacoes, conteudo, metodologia }], savedAt, url }
 *  propostas       [{ mes, inicio, fim, numAulas, conteudos: string[], tecnicas: string[], recursos: string[] }]
 */
const area = chrome.storage.local;

export async function get(key, fallback = null) {
  const res = await area.get(key);
  return res[key] === undefined ? fallback : res[key];
}

export async function set(key, value) {
  await area.set({ [key]: value });
}

export async function remove(key) {
  await area.remove(key);
}

/** Observa mudanças de uma chave (de qualquer ferramenta). Retorna função para parar. */
export function watch(key, callback) {
  const listener = (changes, areaName) => {
    if (areaName === 'local' && key in changes) callback(changes[key].newValue ?? null);
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
