'use client';

import { useState, useEffect } from 'react';

export function useSharedCourses(key = 'cachos_target_courses', initialValue = '') {
  const [value, setValue] = useState(initialValue);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const item = window.localStorage.getItem(key);
      if (item !== null) {
        setValue(item);
      }
    } catch (error) {
      console.warn('Erro ao ler do localStorage', error);
    }
  }, [key]);

  const setStoredValue = (newValue) => {
    try {
      setValue(newValue);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(key, newValue);
      }
    } catch (error) {
      console.warn('Erro ao salvar no localStorage', error);
    }
  };

  return [mounted ? value : initialValue, setStoredValue];
}
