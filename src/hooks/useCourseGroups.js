'use client';

import { useState, useEffect } from 'react';

export function useCourseGroups() {
  const [groups, setGroups] = useState([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const item = window.localStorage.getItem('cachos_tools_course_groups');
      if (item !== null) {
        setGroups(JSON.parse(item));
      }
    } catch (error) {
      console.warn('Erro ao ler grupos de curso do localStorage', error);
    }
  }, []);

  return { groups, mounted };
}
