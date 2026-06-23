'use client';

import { useMemo } from 'react';
import { useApp, AppProvider } from '@/contexts/AppContext';
import { usePrint, PrintProvider } from '@/contexts/PrintContext';
import { useMobile, MobileProvider } from '@/contexts/MobileContext';
import { GradingProvider, useGrading } from '@/contexts/GradingContext';
import { useToast } from '@/contexts/ToastContext';
import { getConcept } from '@/utils/htmlComparison';
import { countPlagiarismAlerts } from '@/utils/plagiarism';
import { exportCSV } from '@/utils/csvExport';
import PageHeader from '@/components/layout/PageHeader';
import UploadSection from '@/components/avaliador/UploadSection';
import PrintUploadSection from '@/components/avaliador/PrintUploadSection';
import MobileUploadSection from '@/components/avaliador/MobileUploadSection';
import StatsSection from '@/components/avaliador/StatsSection';
import FilterBar from '@/components/avaliador/FilterBar';
import StudentCard from '@/components/avaliador/StudentCard';
import PrintStudentCard from '@/components/avaliador/PrintStudentCard';
import MobileStudentCard from '@/components/avaliador/MobileStudentCard';
import DetailModal from '@/components/avaliador/DetailModal';
import PrintDetailModal from '@/components/avaliador/PrintDetailModal';
import MobileDetailModal from '@/components/avaliador/MobileDetailModal';

function AvaliadorContent() {
  const { students, currentFilter, sortValue, searchQuery, setSearchQuery, plagiarismResults } = useApp();
  const { printMode, setPrintMode, printStudents, printFolders } = usePrint();
  const { mobileStudents, mobileFolders } = useMobile();
  const { exportGradingCSV } = useGrading();
  const toast = useToast();
  const { codeFolders, aiEnabled, setAiEnabled } = useApp();

  const currentMode = printMode === 'mobile' ? 'mobile' : printMode ? 'print' : 'code';

  const setMode = (mode) => {
    if (mode === 'code') setPrintMode(false);
    else if (mode === 'print') setPrintMode(true);
    else if (mode === 'mobile') setPrintMode('mobile');
  };

  const filteredStudents = useMemo(() => {
    let list = [...students];
    if (currentFilter !== 'all') list = list.filter(s => getConcept(s.scores.final) === currentFilter);
    const q = searchQuery.trim().toLowerCase();
    if (q) list = list.filter(s => s.name.toLowerCase().includes(q) || s.fileName.toLowerCase().includes(q));
    list.sort((a, b) => {
      if (sortValue === 'score-desc') return b.scores.final - a.scores.final;
      if (sortValue === 'score-asc') return a.scores.final - b.scores.final;
      if (sortValue === 'name-asc') return a.name.localeCompare(b.name);
      if (sortValue === 'name-desc') return b.name.localeCompare(a.name);
      if (sortValue === 'plagiarism') return countPlagiarismAlerts(plagiarismResults, b.name) - countPlagiarismAlerts(plagiarismResults, a.name);
      return 0;
    });
    return list;
  }, [students, currentFilter, sortValue, searchQuery, plagiarismResults]);

  const filteredPrintStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return printStudents;
    return printStudents.filter(s => s.name.toLowerCase().includes(q));
  }, [printStudents, searchQuery]);

  const filteredMobileStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return mobileStudents;
    return mobileStudents.filter(s => s.name.toLowerCase().includes(q));
  }, [mobileStudents, searchQuery]);

  const handleExport = () => {
    if (students.length === 0) {
      toast.warning('Nenhum aluno para exportar.');
      return;
    }
    exportCSV(students, plagiarismResults);
    toast.success('CSV exportado com sucesso!');
  };

  const handleGradingExport = () => {
    const codeList = students.map(s => ({ name: s.name }));
    const printList = printStudents.map(s => ({ name: s.name }));
    const mobileList = mobileStudents.map(s => ({ name: s.name }));
    
    const emptyFolderList = [
      ...(codeFolders || []),
      ...(printFolders || []),
      ...(mobileFolders || [])
    ].map(name => ({ name, isEmpty: true }));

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
  };

  return (
    <>
      <PageHeader title="Avaliador WEB" subtitle="Correção automática de atividades HTML, CSS e JavaScript">
        <div className="flex items-center gap-3">
          {/* Mode Toggle */}
          <div className="flex bg-base-300 rounded-lg p-0.5">
            <button
              className={`btn btn-xs gap-1.5 ${currentMode === 'code' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setMode('code')}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" />
              </svg>
              Código
            </button>
            <button
              className={`btn btn-xs gap-1.5 ${currentMode === 'print' ? 'btn-secondary' : 'btn-ghost'}`}
              onClick={() => setMode('print')}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" />
              </svg>
              Prints
            </button>
            <button
              className={`btn btn-xs gap-1.5 ${currentMode === 'mobile' ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white border-none' : 'btn-ghost'}`}
              onClick={() => setMode('mobile')}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="5" y="2" width="14" height="20" rx="2" ry="2" /><line x1="12" y1="18" x2="12.01" y2="18" />
              </svg>
              Mobile
            </button>
          </div>

          {/* AI Toggle */}
          <label className="flex items-center gap-2 cursor-pointer">
            <span className="text-xs font-semibold text-base-content/70">IA</span>
            <input type="checkbox" className="toggle toggle-primary toggle-sm" checked={aiEnabled} onChange={() => setAiEnabled(!aiEnabled)} />
          </label>

          {/* Export CSV */}
          <button className="btn btn-sm btn-ghost gap-2" onClick={handleExport}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            CSV
          </button>

          {/* Export Grading CSV */}
          <button className="btn btn-sm btn-primary gap-2" onClick={handleGradingExport}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" />
            </svg>
            Baixar Notas
          </button>
        </div>
      </PageHeader>

      <div className="flex flex-col gap-8">
        {/* Upload Section */}
        {currentMode === 'print' && <PrintUploadSection />}
        {currentMode === 'mobile' && <MobileUploadSection />}
        {currentMode === 'code' && <UploadSection />}

        {/* Code mode content */}
        {currentMode === 'code' && (
          <>
            <StatsSection />
            <FilterBar />
            {students.length > 0 && (
              <section>
                {filteredStudents.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {filteredStudents.map((student, idx) => (
                      <StudentCard key={student.name + student.fileName} student={student} index={idx} />
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3 py-16 text-base-content/30">
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
                      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                    <p className="text-sm">Nenhum aluno encontrado para o filtro aplicado.</p>
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {/* Print mode content */}
        {currentMode === 'print' && printStudents.length > 0 && (
          <section>
            <div className="flex items-center gap-3 mb-4">
              <div className="relative flex-1 max-w-xs">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="absolute left-3 top-1/2 -translate-y-1/2 text-base-content/30">
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input type="text" className="input input-sm input-bordered w-full pl-9" placeholder="Buscar aluno..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
              </div>
              <span className="text-sm text-base-content/50">{filteredPrintStudents.length} aluno{filteredPrintStudents.length !== 1 ? 's' : ''}</span>
            </div>
            {filteredPrintStudents.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredPrintStudents.map((student, idx) => (
                  <PrintStudentCard key={student.name} student={student} index={idx} />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 py-16 text-base-content/30">
                <p className="text-sm">Nenhum aluno encontrado.</p>
              </div>
            )}
          </section>
        )}

        {/* Mobile mode content */}
        {currentMode === 'mobile' && mobileStudents.length > 0 && (
          <section>
            <div className="flex items-center gap-3 mb-4">
              <div className="relative flex-1 max-w-xs">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="absolute left-3 top-1/2 -translate-y-1/2 text-base-content/30">
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input type="text" className="input input-sm input-bordered w-full pl-9" placeholder="Buscar aluno..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
              </div>
              <span className="text-sm text-base-content/50">{filteredMobileStudents.length} projeto{filteredMobileStudents.length !== 1 ? 's' : ''}</span>
            </div>
            {filteredMobileStudents.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredMobileStudents.map((student, idx) => (
                  <MobileStudentCard key={student.name} student={student} index={idx} />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 py-16 text-base-content/30">
                <p className="text-sm">Nenhum aluno encontrado.</p>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Modals */}
      {currentMode === 'code' && <DetailModal />}
      {currentMode === 'print' && <PrintDetailModal />}
      {currentMode === 'mobile' && <MobileDetailModal />}
    </>
  );
}

export default function AvaliadorPage() {
  return (
    <AppProvider>
      <PrintProvider>
        <MobileProvider>
          <GradingProvider>
            <AvaliadorContent />
          </GradingProvider>
        </MobileProvider>
      </PrintProvider>
    </AppProvider>
  );
}
