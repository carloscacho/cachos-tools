'use client';

import { useSyncExternalStore, useMemo, useCallback } from 'react';
import { cleanSectionName } from '@/utils/moodle';

const KEY = 'cachos_course_sections';
const EVENT = 'cachos-sections-changed';

function subscribe(callback) {
  window.addEventListener('storage', callback);
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(EVENT, callback);
  };
}

function getSnapshot() {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/**
 * Seções importadas do Moodle (compartilhadas entre todas as ferramentas e
 * sincronizadas entre componentes da mesma página).
 */
export function useCourseSections() {
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => null);

  const data = useMemo(() => {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      // Limpa nomes salvos por versões antigas do coletor
      if (Array.isArray(parsed?.sections)) {
        parsed.sections = parsed.sections.map(s => ({ ...s, name: cleanSectionName(s.name) }));
      }
      return parsed;
    } catch {
      return null;
    }
  }, [raw]);

  const save = useCallback((payload) => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(payload));
    } catch (error) {
      console.warn('Erro ao salvar seções no localStorage', error);
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  const clear = useCallback(() => {
    try {
      window.localStorage.removeItem(KEY);
    } catch { /* ignore */ }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { data, sections: data?.sections || [], save, clear };
}
