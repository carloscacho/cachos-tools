'use client';

import { createContext, useContext, useState, useCallback } from 'react';
import {
  readFileText, collectMobileFiles, groupMobileFilesByStudent,
  hasDirectoryPicker, readFileAsDataUrl
} from '@/utils/fileHandlers';
import { detectCodePlagiarism } from '@/utils/codePlagiarism';

const MobileContext = createContext(null);

export function useMobile() {
  const ctx = useContext(MobileContext);
  if (!ctx) throw new Error('useMobile must be used within MobileProvider');
  return ctx;
}

export function MobileProvider({ children }) {
  const [mobileStudents, setMobileStudents] = useState([]);
  const [mobileFolders, setMobileFolders] = useState([]);
  const [mobileFolderName, setMobileFolderName] = useState('');
  const [selectedMobileStudent, setSelectedMobileStudent] = useState(null);
  const [mobileAiEvaluations, setMobileAiEvaluations] = useState({});
  const [mobileAiIntegrity, setMobileAiIntegrity] = useState({});
  const [mobilePlagiarism, setMobilePlagiarism] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, text: '' });

  const loadMobileStudents = useCallback(async () => {
    try {
      if (!hasDirectoryPicker) return null;
      const dirHandle = await window.showDirectoryPicker();
      setMobileFolderName(dirHandle.name);
      
      const folders = [];
      for await (const [name, handle] of dirHandle.entries()) {
        if (handle.kind === 'directory') {
          const cleanedFolder = name.replace(/_\d+_.*$/, '').replace(/[_-]/g, ' ').trim() || name;
          folders.push(cleanedFolder);
        }
      }
      setMobileFolders(folders);

      const entries = await collectMobileFiles(dirHandle);
      if (entries.length === 0) return null;

      setIsProcessing(true);
      const studentMap = groupMobileFilesByStudent(entries);
      const studentNames = [...studentMap.keys()];
      const students = [];

      for (let i = 0; i < studentNames.length; i++) {
        const name = studentNames[i];
        const studentData = studentMap.get(name);
        setProgress({ current: i + 1, total: studentNames.length, text: `Processando: ${name}` });

        const filesWithContent = [];
        for (const fileEntry of studentData.files) {
          try {
            let content;
            if (fileEntry.isBinary) {
              const dataUrl = await readFileAsDataUrl(fileEntry.file);
              content = dataUrl.split(',')[1];
            } else {
              content = await readFileText(fileEntry.file);
            }
            filesWithContent.push({
              name: fileEntry.name,
              relativePath: fileEntry.relativePath,
              content,
              type: fileEntry.type,
              isBinary: !!fileEntry.isBinary,
            });
          } catch {
            // Skip files that can't be read
          }
        }

        students.push({ name, files: filesWithContent });
        await new Promise(r => setTimeout(r, 0));
      }

      setProgress({ current: studentNames.length, total: studentNames.length, text: 'Verificando plágio entre projetos...' });
      await new Promise(r => setTimeout(r, 0));
      try {
        setMobilePlagiarism(detectCodePlagiarism(students));
      } catch (err) {
        console.error('Erro na detecção de plágio:', err);
        setMobilePlagiarism([]);
      }

      setMobileStudents(students);
      setProgress({ current: studentNames.length, total: studentNames.length, text: 'Concluído!' });
      setTimeout(() => setIsProcessing(false), 1200);
      return students;
    } catch (e) {
      if (e.name !== 'AbortError') console.error(e);
      setIsProcessing(false);
      return null;
    }
  }, []);

  const addMobileAiEvaluation = useCallback((studentName, result) => {
    setMobileAiEvaluations(prev => ({ ...prev, [studentName]: result }));
  }, []);

  const addMobileAiIntegrity = useCallback((studentName, result) => {
    setMobileAiIntegrity(prev => ({ ...prev, [studentName]: result }));
  }, []);

  const countMobilePlagiarismAlerts = useCallback((studentName) => {
    return mobilePlagiarism.filter(
      r => r.isSuspect && (r.studentA === studentName || r.studentB === studentName)
    ).length;
  }, [mobilePlagiarism]);

  const value = {
    mobileStudents, mobileFolders, mobileFolderName,
    selectedMobileStudent, mobileAiEvaluations, mobileAiIntegrity, mobilePlagiarism,
    isProcessing, progress,
    setSelectedMobileStudent,
    loadMobileStudents, addMobileAiEvaluation, addMobileAiIntegrity, countMobilePlagiarismAlerts,
  };

  return <MobileContext.Provider value={value}>{children}</MobileContext.Provider>;
}
