'use client';

import { useMemo, useEffect } from 'react';
import { useApp } from '@/contexts/AppContext';
import { usePrint } from '@/contexts/PrintContext';
import { useMobile } from '@/contexts/MobileContext';
import { useGrading } from '@/contexts/GradingContext';
import { useToast } from '@/contexts/ToastContext';
import { getConcept } from '@/utils/htmlComparison';
import { countPlagiarismAlerts } from '@/utils/plagiarism';
import { exportCSV } from '@/utils/csvExport';
import { buildPreenchedorScriptComNotas } from '@/scripts/moodle-scripts';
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

export default function AvaliadorContent({ mode = 'code' }) {
  const { students, currentFilter, sortValue, searchQuery, setSearchQuery, plagiarismResults, codeFolders, codeFolderName, aiEnabled, setAiEnabled, useGabarito, setUseGabarito } = useApp();
  const { printStudents, printFolders, printFolderName, setPrintMode } = usePrint();
  const { mobileStudents, mobileFolders, mobileFolderName } = useMobile();
  const { exportGradingCSV, buildGradingRows, allowPairs, setAllowPairs } = useGrading();
  const toast = useToast();

  useEffect(() => {
    if (mode === 'code') setPrintMode(false);
    if (mode === 'print') setPrintMode(true);
    if (mode === 'mobile') setPrintMode('mobile');
  }, [mode, setPrintMode]);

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

  // Junta alunos de todos os avaliadores (código, prints, mobile) + pastas vazias, sem repetir
  const collectAllStudents = () => {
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

    return allStudents;
  };

  const handleGradingExport = () => {
    const allStudents = collectAllStudents();
    if (allStudents.length === 0) {
      toast.warning('Nenhum aluno para exportar.');
      return;
    }
    const activeFolderName = codeFolderName || printFolderName || mobileFolderName || '';
    exportGradingCSV(allStudents, activeFolderName);
    toast.success('Notas exportadas com sucesso!');
  };

  const handleCopyMoodleScript = () => {
    const allStudents = collectAllStudents();
    if (allStudents.length === 0) {
      toast.warning('Nenhum aluno para exportar.');
      return;
    }
    const rows = buildGradingRows(allStudents);
    const comNota = rows.filter(r => r.nota !== '').length;
    const script = buildPreenchedorScriptComNotas(rows);

    navigator.clipboard.writeText(script).then(() => {
      toast.success(`Script copiado com ${comNota} nota${comNota !== 1 ? 's' : ''}! Cole no console (F12) da página "Ver todos os envios" do Moodle com a Avaliação rápida ativa.`);
    }).catch(() => {
      toast.error('Erro ao copiar o script. Use "Baixar CSV" como alternativa.');
    });
  };

  const getPageTitle = () => {
    if (mode === 'code') return "Avaliador WEB (Código)";
    if (mode === 'print') return "Avaliador de Prints";
    if (mode === 'mobile') return "Avaliador Mobile";
    return "Avaliador WEB";
  };

  const getPageSubtitle = () => {
    if (mode === 'code') return "Correção automática de atividades HTML, CSS e JavaScript";
    if (mode === 'print') return "Avaliação baseada em imagens/prints de tela";
    if (mode === 'mobile') return "Avaliação de projetos React (Vite)";
    return "";
  };

  return (
    <>
      <PageHeader title={getPageTitle()} subtitle={getPageSubtitle()}>
        <div className="flex items-center gap-3">
          {(mode === 'code' || mode === 'mobile') && (
            <label className="flex items-center gap-2 cursor-pointer group" title="Mostra a avaliação por IA (nota e feedback) ao abrir cada aluno">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider group-hover:text-slate-700 dark:group-hover:text-slate-300 transition-colors">IA</span>
              <input type="checkbox" className="appearance-none w-8 h-4 bg-slate-300 dark:bg-slate-700 rounded-full checked:bg-violet-500 relative cursor-pointer after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all checked:after:translate-x-4 shadow-inner" checked={aiEnabled} onChange={() => setAiEnabled(!aiEnabled)} />
            </label>
          )}

          {mode === 'code' && (
            <>
              <label className="flex items-center gap-2 cursor-pointer border-l border-slate-200 dark:border-slate-800 pl-4 ml-1 group">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider group-hover:text-slate-700 dark:group-hover:text-slate-300 transition-colors">Usar Gabarito</span>
                <input type="checkbox" className="appearance-none w-8 h-4 bg-slate-300 dark:bg-slate-700 rounded-full checked:bg-emerald-500 relative cursor-pointer after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all checked:after:translate-x-4 shadow-inner" checked={useGabarito} onChange={() => setUseGabarito(!useGabarito)} />
              </label>
            </>
          )}

          <label className="flex items-center gap-2 cursor-pointer border-l border-slate-200 dark:border-slate-800 pl-4 ml-1 group">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider group-hover:text-slate-700 dark:group-hover:text-slate-300 transition-colors">Atividade em Dupla</span>
            <input type="checkbox" className="appearance-none w-8 h-4 bg-slate-300 dark:bg-slate-700 rounded-full checked:bg-sky-500 relative cursor-pointer after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all checked:after:translate-x-4 shadow-inner" checked={allowPairs} onChange={() => setAllowPairs(!allowPairs)} />
          </label>

          {mode === 'code' && (
            <button className="px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg text-sm font-bold transition-colors flex items-center gap-2" onClick={handleExport} title="Relatório completo da avaliação automática (scores e plágio)">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              CSV
            </button>
          )}

          <button className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg text-sm font-bold transition-colors flex items-center gap-2" onClick={handleGradingExport} title="Baixar as notas em CSV (nome;nota;comentario;plagio)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" />
            </svg>
            Baixar CSV
          </button>

          <button className="px-4 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-sm font-bold transition-colors shadow-sm flex items-center gap-2" onClick={handleCopyMoodleScript} title="Copia o script do Moodle já com as notas. Basta colar no console da página de envios.">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            Copiar Script Moodle
          </button>
        </div>
      </PageHeader>

      <div className="flex flex-col gap-8">
        {mode === 'print' && <PrintUploadSection />}
        {mode === 'mobile' && <MobileUploadSection />}
        {mode === 'code' && <UploadSection />}

        {mode === 'code' && (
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
                  <div className="flex flex-col items-center gap-4 py-16 text-slate-400 dark:text-slate-500">
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
                      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                    <p className="text-sm font-medium">Nenhum aluno encontrado para o filtro aplicado.</p>
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {mode === 'print' && printStudents.length > 0 && (
          <section>
            <div className="flex items-center gap-4 mb-6">
              <div className="relative flex-1 max-w-xs">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input type="text" className="px-3 py-2 pl-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-2 focus:ring-violet-500 outline-none w-full text-sm text-slate-800 dark:text-slate-200 shadow-sm transition-shadow" placeholder="Buscar aluno..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
              </div>
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{filteredPrintStudents.length} aluno{filteredPrintStudents.length !== 1 ? 's' : ''}</span>
            </div>
            {filteredPrintStudents.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredPrintStudents.map((student, idx) => (
                  <PrintStudentCard key={student.name} student={student} index={idx} />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4 py-16 text-slate-400 dark:text-slate-500">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <p className="text-sm font-medium">Nenhum aluno encontrado.</p>
              </div>
            )}
          </section>
        )}

        {mode === 'mobile' && mobileStudents.length > 0 && (
          <section>
            <div className="flex items-center gap-4 mb-6">
              <div className="relative flex-1 max-w-xs">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input type="text" className="px-3 py-2 pl-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-2 focus:ring-violet-500 outline-none w-full text-sm text-slate-800 dark:text-slate-200 shadow-sm transition-shadow" placeholder="Buscar aluno..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
              </div>
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{filteredMobileStudents.length} projeto{filteredMobileStudents.length !== 1 ? 's' : ''}</span>
            </div>
            {filteredMobileStudents.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredMobileStudents.map((student, idx) => (
                  <MobileStudentCard key={student.name} student={student} index={idx} />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4 py-16 text-slate-400 dark:text-slate-500">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <p className="text-sm font-medium">Nenhum aluno encontrado.</p>
              </div>
            )}
          </section>
        )}
      </div>

      {mode === 'code' && <DetailModal />}
      {mode === 'print' && <PrintDetailModal />}
      {mode === 'mobile' && <MobileDetailModal />}
    </>
  );
}
