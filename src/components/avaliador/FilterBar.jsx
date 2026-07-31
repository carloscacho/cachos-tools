'use client';

import { useApp } from '@/contexts/AppContext';

const CONCEPTS = ['all', 'A', 'B', 'C', 'D', 'F'];

export default function FilterBar() {
  const { students, currentFilter, setCurrentFilter, sortValue, setSortValue, searchQuery, setSearchQuery } = useApp();

  if (students.length === 0) return null;

  return (
    <div className="flex items-center gap-3 flex-wrap">
      {/* Search */}
      <div className="relative flex-1 min-w-[200px]">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="text"
          className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-slate-800 dark:text-slate-200"
          placeholder="Buscar aluno..."
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
        />
      </div>

      {/* Sort */}
      <select
        className="py-2 pl-3 pr-8 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 appearance-none"
        style={{ backgroundImage: 'url("data:image/svg+xml,%3csvg xmlns=\'http://www.w3.org/2000/svg\' fill=\'none\' viewBox=\'0 0 20 20\'%3e%3cpath stroke=\'%236b7280\' stroke-linecap=\'round\' stroke-linejoin=\'round\' stroke-width=\'1.5\' d=\'M6 8l4 4 4-4\'/%3e%3c/svg%3e")', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.5em 1.5em' }}
        value={sortValue}
        onChange={e => setSortValue(e.target.value)}
      >
        <option value="score-desc">Maior nota</option>
        <option value="score-asc">Menor nota</option>
        <option value="name-asc">Nome A-Z</option>
        <option value="name-desc">Nome Z-A</option>
        <option value="plagiarism">Plágio</option>
      </select>

      {/* Concept filters */}
      <div className="flex overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
        {CONCEPTS.map(c => {
          const isSelected = currentFilter === c;
          return (
            <button
              key={c}
              className={`px-3 py-1.5 text-sm font-medium transition-colors border-r border-slate-200 dark:border-slate-700 last:border-r-0 ${
                isSelected 
                  ? 'bg-indigo-600 text-white' 
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
              onClick={() => setCurrentFilter(c)}
            >
              {c === 'all' ? 'Todos' : c}
            </button>
          );
        })}
      </div>
    </div>
  );
}
