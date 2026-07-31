'use client';

import { createContext, useContext, useState, useCallback } from 'react';
import { compareCode } from '@/utils/htmlComparison';
import { detectPlagiarism } from '@/utils/plagiarism';
import {
  readFileText, extractStudentName, collectStudentFiles,
  normalizeFileList, groupFilesByStudent,
  hasFileSystemAccess, hasDirectoryPicker,
} from '@/utils/fileHandlers';

const AppContext = createContext(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}

export function AppProvider({ children }) {
  // ─── State ───
  const [gabaritoHTML, setGabaritoHTML] = useState(null);
  const [gabaritoCSS, setGabaritoCSS] = useState(null);
  const [gabaritoJS, setGabaritoJS] = useState(null);
  const [gabaritoName, setGabaritoName] = useState(null);
  const [gabaritoFilesMap, setGabaritoFilesMap] = useState({});
  const [gabaritoHtmlFiles, setGabaritoHtmlFiles] = useState([]);
  const [students, setStudents] = useState([]);
  // students: [{ name, fileName, html, css, js, scores }]
  const [codeFolders, setCodeFolders] = useState([]);
  const [codeFolderName, setCodeFolderName] = useState('');
  const [plagiarismResults, setPlagiarismResults] = useState([]);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [useGabarito, setUseGabarito] = useState(true);
  const [aiEvaluations, setAiEvaluations] = useState({});
  const [aiPlagiarism, setAiPlagiarism] = useState({});

  // File type checkboxes: which types to evaluate
  const [evalTypes, setEvalTypes] = useState({ html: true, css: false, js: false });

  // UI state
  const [currentFilter, setCurrentFilter] = useState('all');
  const [sortValue, setSortValue] = useState('score-desc');
  const [searchQuery, setSearchQuery] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, text: '' });
  const [selectedStudent, setSelectedStudent] = useState(null);

  // ─── Actions ───

  const loadGabarito = useCallback(async () => {
    try {
      if (hasDirectoryPicker) {
        const dirHandle = await window.showDirectoryPicker();
        const entries = await collectStudentFiles(dirHandle);

        let htmlContent = null, cssContent = null, jsContent = null;
        let mainName = 'gabarito';
        let filesMap = {};
        let htmlFiles = [];

        // Ordenar para garantir que index.html e reset.css fiquem primeiro
        entries.sort((a, b) => {
          const aName = a.file.name.toLowerCase();
          const bName = b.file.name.toLowerCase();
          if (aName === 'index.html') return -1;
          if (bName === 'index.html') return 1;
          if (aName.includes('reset.css')) return -1;
          if (bName.includes('reset.css')) return 1;
          return aName.localeCompare(bName);
        });

        for (const entry of entries) {
          const content = await readFileText(entry.file);
          filesMap[entry.file.name] = content;
          if (entry.type === 'html') { 
            htmlFiles.push(entry.file.name);
            htmlContent = htmlContent ? htmlContent + `\n<!-- --- ${entry.file.name} --- -->\n` + content : content; 
            mainName = entry.file.name; 
          }
          if (entry.type === 'css') {
            cssContent = cssContent ? cssContent + `\n/* --- ${entry.file.name} --- */\n` + content : content;
          }
          if (entry.type === 'js') {
            jsContent = jsContent ? jsContent + `\n// --- ${entry.file.name} --- \n` + content : content;
          }
        }

        if (!htmlContent && !cssContent && !jsContent) {
          return null;
        }

        setGabaritoHTML(htmlContent);
        setGabaritoCSS(cssContent);
        setGabaritoJS(jsContent);
        setGabaritoName(mainName);
        setGabaritoFilesMap(filesMap);
        setGabaritoHtmlFiles(htmlFiles);

        // Auto-detect which types are available
        setEvalTypes({
          html: !!htmlContent,
          css: !!cssContent,
          js: !!jsContent,
        });

        return mainName;
      } else if (hasFileSystemAccess) {
        const [fh] = await window.showOpenFilePicker({
          types: [{ description: 'HTML', accept: { 'text/html': ['.html', '.htm'] } }],
          multiple: false,
        });
        const file = await fh.getFile();
        const html = await readFileText(file);
        setGabaritoHTML(html);
        setGabaritoName(file.name);
        return file.name;
      } else {
        return 'fallback';
      }
    } catch (e) {
      if (e.name !== 'AbortError') console.error(e);
      return null;
    }
  }, []);

  const applyGabaritoFile = useCallback(async (file) => {
    const html = await readFileText(file);
    setGabaritoHTML(html);
    setGabaritoName(file.name);
    return file.name;
  }, []);

  const loadStudentFolder = useCallback(async () => {
    try {
      if (hasDirectoryPicker) {
        const dirHandle = await window.showDirectoryPicker();
        setCodeFolderName(dirHandle.name);
        
        const folders = [];
        for await (const [name, handle] of dirHandle.entries()) {
          if (handle.kind === 'directory') {
            const cleanedFolder = name.replace(/_\d+_.*$/, '').replace(/[_-]/g, ' ').trim() || name;
            folders.push(cleanedFolder);
          }
        }
        setCodeFolders(folders);

        const entries = await collectStudentFiles(dirHandle);
        return entries;
      } else {
        return 'fallback';
      }
    } catch (e) {
      if (e.name !== 'AbortError') console.error(e);
      return null;
    }
  }, []);

  const processFiles = useCallback(async (input, currentGabaritoHTML) => {
    const gabHtml = currentGabaritoHTML || gabaritoHTML;
    if (useGabarito && !gabHtml && !gabaritoCSS && !gabaritoJS) return;

    let entries;
    if (input instanceof FileList || (Array.isArray(input) && input[0] instanceof File)) {
      entries = normalizeFileList(input);
    } else {
      entries = (input || []).filter(e => e && e.file);
    }

    if (entries.length === 0) return [];

    setIsProcessing(true);

    // Group by student
    const studentMap = groupFilesByStudent(entries);
    const newStudents = [];
    const studentNames = [...studentMap.keys()];

    for (let i = 0; i < studentNames.length; i++) {
      const studentData = studentMap.get(studentNames[i]);
      setProgress({
        current: i + 1,
        total: studentNames.length,
        text: `Analisando: ${studentData.name}`,
      });

      // Read each file type
      let htmlContent = null, cssContent = null, jsContent = null;
      let mainFileName = studentData.name;
      let filesMap = {};
      let htmlFiles = [];

      // Ordenar arquivos do aluno
      studentData.rawEntries.sort((a, b) => {
        const aName = a.file.name.toLowerCase();
        const bName = b.file.name.toLowerCase();
        if (aName === 'index.html') return -1;
        if (bName === 'index.html') return 1;
        if (aName.includes('reset.css')) return -1;
        if (bName.includes('reset.css')) return 1;
        return aName.localeCompare(bName);
      });

      for (const entry of studentData.rawEntries) {
        const content = await readFileText(entry.file);
        filesMap[entry.file.name] = content;
        if (entry.type === 'html') { 
          htmlFiles.push(entry.file.name);
          htmlContent = htmlContent ? htmlContent + `\n<!-- --- ${entry.file.name} --- -->\n` + content : content;
          mainFileName = entry.file.name; 
        }
        if (entry.type === 'css') {
          cssContent = cssContent ? cssContent + `\n/* --- ${entry.file.name} --- */\n` + content : content;
        }
        if (entry.type === 'js') {
          jsContent = jsContent ? jsContent + `\n// --- ${entry.file.name} --- \n` + content : content;
        }
      }

      // Calculate scores with priority: JS > CSS > HTML
      const scores = compareCode(
        { html: gabHtml, css: gabaritoCSS, js: gabaritoJS },
        { html: htmlContent, css: cssContent, js: jsContent },
      );

      newStudents.push({
        name: studentData.name,
        fileName: mainFileName,
        html: htmlContent,
        css: cssContent,
        js: jsContent,
        scores,
        filesMap,
        htmlFiles,
      });

      await new Promise(r => setTimeout(r, 0));
    }

    setStudents(newStudents);

    // Run plagiarism detection
    setProgress({ current: studentNames.length, total: studentNames.length, text: 'Detectando plágio...' });
    await new Promise(r => setTimeout(r, 0));
    const plagResults = detectPlagiarism(newStudents);
    setPlagiarismResults(plagResults);

    setProgress({ current: studentNames.length, total: studentNames.length, text: 'Concluído!' });
    setTimeout(() => setIsProcessing(false), 1200);

    return newStudents;
  }, [gabaritoHTML, gabaritoCSS, gabaritoJS, useGabarito]);

  const addAiEvaluation = useCallback((studentName, evaluation) => {
    setAiEvaluations(prev => ({ ...prev, [studentName]: evaluation }));
  }, []);

  const addAiPlagiarism = useCallback((key, analysis) => {
    setAiPlagiarism(prev => ({ ...prev, [key]: analysis }));
  }, []);

  const toggleEvalType = useCallback((type) => {
    setEvalTypes(prev => ({ ...prev, [type]: !prev[type] }));
  }, []);

  const value = {
    // State
    gabaritoHTML, gabaritoCSS, gabaritoJS, gabaritoName,
    gabaritoFilesMap, gabaritoHtmlFiles,
    students, plagiarismResults, codeFolders, codeFolderName,
    aiEnabled, aiEvaluations, aiPlagiarism,
    evalTypes, useGabarito,
    currentFilter, sortValue, searchQuery,
    isProcessing, progress, selectedStudent,

    // Setters
    setAiEnabled, setCurrentFilter, setSortValue, setSearchQuery,
    setSelectedStudent, toggleEvalType, setUseGabarito,

    // Actions
    loadGabarito, applyGabaritoFile,
    loadStudentFolder, processFiles,
    addAiEvaluation, addAiPlagiarism,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
