'use client';

import { useApp } from '@/contexts/AppContext';
import { useGrading } from '@/contexts/GradingContext';
import { usePrint } from '@/contexts/PrintContext';
import { useMobile } from '@/contexts/MobileContext';
import { useToast } from '@/contexts/ToastContext';
import { exportCSV } from '@/utils/csvExport';

export default function Header() {
  const { aiEnabled, setAiEnabled, students, plagiarismResults, codeFolders } = useApp();
  const { exportGradingCSV } = useGrading();
  const { printMode, setPrintMode, printStudents, printFolders } = usePrint();
  const { mobileStudents, mobileFolders } = useMobile();
  const toast = useToast();

  // Mode: 'code' | 'print' | 'mobile'
  // printMode is a legacy boolean; we repurpose it alongside a new state
  // We'll use printMode for 'print' and a query param approach:
  // printMode === false && mobileMode === false → code
  // printMode === true → print
  // printMode === 'mobile' → mobile (we extend printMode usage)
  
  const currentMode = printMode === 'mobile' ? 'mobile' : printMode ? 'print' : 'code';

  const setMode = (mode) => {
    if (mode === 'code') setPrintMode(false);
    else if (mode === 'print') setPrintMode(true);
    else if (mode === 'mobile') setPrintMode('mobile');
  };

  const handleExport = () => {
    if (students.length === 0) {
      toast.warning('Nenhum aluno para exportar.');
      return;
    }
    exportCSV(students, plagiarismResults);
    toast.success('CSV exportado com sucesso!');
  };

  return (
    <header className="navbar bg-base-200/70 backdrop-blur-lg border-b border-base-300 sticky top-0 z-50 px-6">
      <div className="flex-1 gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-lg">
          <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
            <rect width="36" height="36" rx="10" fill="url(#logoGrad)" />
            <text x="50%" y="55%" dominantBaseline="middle" textAnchor="middle" fontSize="18" fontWeight="700" fill="#fff" fontFamily="monospace">&lt;/&gt;</text>
            <defs>
              <linearGradient id="logoGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                <stop stopColor="#6366f1" />
                <stop offset="1" stopColor="#8b5cf6" />
              </linearGradient>
            </defs>
          </svg>
        </div>
        <div>
          <h1 className="text-lg font-bold tracking-tight">Avaliador WEB</h1>
          <p className="text-xs text-base-content/50">Correção automática de atividades</p>
        </div>
      </div>

      <div className="flex-none flex items-center gap-4">
        {/* Mode Toggle — 3 modes */}
        <div className="flex bg-base-300 rounded-lg p-0.5">
          <button
            className={`btn btn-xs gap-1.5 ${currentMode === 'code' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setMode('code')}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="16 18 22 12 16 6" />
              <polyline points="8 6 2 12 8 18" />
            </svg>
            Código
          </button>
          <button
            className={`btn btn-xs gap-1.5 ${currentMode === 'print' ? 'btn-secondary' : 'btn-ghost'}`}
            onClick={() => setMode('print')}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
            Prints
          </button>
          <button
            className={`btn btn-xs gap-1.5 ${currentMode === 'mobile' ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white border-none' : 'btn-ghost'}`}
            onClick={() => setMode('mobile')}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
              <line x1="12" y1="18" x2="12.01" y2="18" />
            </svg>
            Mobile
          </button>
        </div>

        {/* AI Toggle */}
        <label className="flex items-center gap-2 cursor-pointer">
          <span className="text-xs font-semibold text-base-content/70">IA</span>
          <input
            type="checkbox"
            className="toggle toggle-primary toggle-sm"
            checked={aiEnabled}
            onChange={() => setAiEnabled(!aiEnabled)}
          />
        </label>

        {/* Export CSV */}
        <button className="btn btn-sm btn-ghost gap-2" onClick={handleExport}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          CSV
        </button>

        {/* Export Grading CSV */}
        <button
          className="btn btn-sm btn-primary gap-2"
          onClick={() => {
            // Merge code students, print students, and mobile students for export
            const codeList = students.map(s => ({ name: s.name }));
            const printList = printStudents.map(s => ({ name: s.name }));
            const mobileList = mobileStudents.map(s => ({ name: s.name }));
            
            const emptyFolderList = [
              ...(codeFolders || []),
              ...(printFolders || []),
              ...(mobileFolders || [])
            ].map(name => ({ name, isEmpty: true }));

            // Deduplicate by name
            const nameSet = new Set();
            const allStudents = [];
            
            for (const s of [...codeList, ...printList, ...mobileList]) {
              if (!nameSet.has(s.name)) {
                nameSet.add(s.name);
                allStudents.push(s);
              }
            }
            
            for (const s of emptyFolderList) {
              if (!nameSet.has(s.name)) {
                nameSet.add(s.name);
                allStudents.push(s);
              }
            }
            
            if (allStudents.length === 0) {
              toast.warning('Nenhum aluno para exportar.');
              return;
            }
            exportGradingCSV(allStudents);
            toast.success('Notas exportadas com sucesso!');
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
            <polyline points="10 9 9 9 8 9" />
          </svg>
          Baixar Notas
        </button>
      </div>
    </header>
  );
}
