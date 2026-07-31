'use client';

import { createContext, useContext, useState, useCallback } from 'react';
import { readFileAsDataUrl, collectImageFiles, groupImagesByStudent, extractStudentName, hasDirectoryPicker } from '@/utils/fileHandlers';
import { computeDHash, detectPrintPlagiarism, resizeImageForAI } from '@/utils/imageHash';

const PrintContext = createContext(null);

export function usePrint() {
  const ctx = useContext(PrintContext);
  if (!ctx) throw new Error('usePrint must be used within PrintProvider');
  return ctx;
}

export function PrintProvider({ children }) {
  const [printMode, setPrintMode] = useState(false);
  const [gabaritoType, setGabaritoType] = useState(null);
  const [gabaritoImages, setGabaritoImages] = useState([]);
  const [gabaritoName, setGabaritoName] = useState(null);
  const [printStudents, setPrintStudents] = useState([]);
  const [printFolders, setPrintFolders] = useState([]);
  const [printFolderName, setPrintFolderName] = useState('');
  const [printPlagiarism, setPrintPlagiarism] = useState([]);
  const [printAiEvaluations, setPrintAiEvaluations] = useState({});
  const [printAiPlagiarism, setPrintAiPlagiarism] = useState({});
  const [selectedPrintStudent, setSelectedPrintStudent] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, text: '' });

  const loadPrintGabarito = useCallback(async () => {
    try {
      if (!hasDirectoryPicker) return null;
      const dirHandle = await window.showDirectoryPicker();
      const entries = await collectImageFiles(dirHandle);
      if (entries.length === 0) return null;

      const images = [];
      for (const entry of entries) {
        const dataUrl = await readFileAsDataUrl(entry.file);
        images.push({ name: entry.file.name, dataUrl });
      }

      setGabaritoImages(images);
      setGabaritoType('image');
      setGabaritoName(dirHandle.name);
      return dirHandle.name;
    } catch (e) {
      if (e.name !== 'AbortError') console.error(e);
      return null;
    }
  }, []);

  const useCodeAsGabarito = useCallback((gabName) => {
    setGabaritoType('code');
    setGabaritoName(gabName || 'Código');
    setGabaritoImages([]);
  }, []);

  const loadPrintStudents = useCallback(async () => {
    try {
      if (!hasDirectoryPicker) return null;
      const dirHandle = await window.showDirectoryPicker();
      setPrintFolderName(dirHandle.name);
      
      const folders = [];
      for await (const [name, handle] of dirHandle.entries()) {
        if (handle.kind === 'directory') {
          const cleanedFolder = name.replace(/_\d+_.*$/, '').replace(/[_-]/g, ' ').trim() || name;
          folders.push(cleanedFolder);
        }
      }
      setPrintFolders(folders);

      const entries = await collectImageFiles(dirHandle);
      if (entries.length === 0) return null;

      setIsProcessing(true);
      const studentMap = groupImagesByStudent(entries);
      const studentNames = [...studentMap.keys()];
      const students = [];

      for (let i = 0; i < studentNames.length; i++) {
        const name = studentNames[i];
        const studentData = studentMap.get(name);
        setProgress({ current: i + 1, total: studentNames.length, text: `Processando: ${name}` });

        const images = [];
        const documents = [];
        for (const entry of studentData.files) {
          const file = entry.file;
          if (entry.type === 'image') {
            const dataUrl = await readFileAsDataUrl(file);
            const hash = await computeDHash(dataUrl);
            images.push({ name: file.name, dataUrl, hash });
          } else {
            const url = URL.createObjectURL(file);
            documents.push({ name: file.name, url, type: entry.type });
          }
        }

        students.push({ name, images, documents });
        await new Promise(r => setTimeout(r, 0));
      }

      setPrintStudents(students);
      setProgress({ current: studentNames.length, total: studentNames.length, text: 'Detectando plágio visual...' });
      await new Promise(r => setTimeout(r, 0));
      const plagResults = detectPrintPlagiarism(students);
      setPrintPlagiarism(plagResults);

      setProgress({ current: studentNames.length, total: studentNames.length, text: 'Concluído!' });
      setTimeout(() => setIsProcessing(false), 1200);
      return students;
    } catch (e) {
      if (e.name !== 'AbortError') console.error(e);
      setIsProcessing(false);
      return null;
    }
  }, []);

  const addPrintAiEvaluation = useCallback((studentName, result) => {
    setPrintAiEvaluations(prev => ({ ...prev, [studentName]: result }));
  }, []);

  const addPrintAiPlagiarism = useCallback((key, analysis) => {
    setPrintAiPlagiarism(prev => ({ ...prev, [key]: analysis }));
  }, []);

  const countPrintPlagiarismAlerts = useCallback((studentName) => {
    return printPlagiarism.filter(
      r => r.isSuspect && (r.studentA === studentName || r.studentB === studentName)
    ).length;
  }, [printPlagiarism]);

  const value = {
    printMode, gabaritoType, gabaritoImages, gabaritoName,
    printStudents, printPlagiarism, printFolders, printFolderName,
    printAiEvaluations, printAiPlagiarism,
    selectedPrintStudent,
    isProcessing, progress,
    setPrintMode, setSelectedPrintStudent,
    loadPrintGabarito, useCodeAsGabarito,
    loadPrintStudents,
    addPrintAiEvaluation, addPrintAiPlagiarism,
    countPrintPlagiarismAlerts,
  };

  return <PrintContext.Provider value={value}>{children}</PrintContext.Provider>;
}
