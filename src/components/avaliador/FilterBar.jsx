'use client';

import { useApp } from '@/contexts/AppContext';

const CONCEPTS = ['all', 'A', 'B', 'C', 'D', 'F'];

export default function FilterBar() {
  const { students, currentFilter, setCurrentFilter, sortValue, setSortValue, searchQuery, setSearchQuery } = useApp();

  if (students.length === 0) return null;

  return (
    <div className="flex items-center gap-3 flex-wrap">
      {/* Search */}
      <label className="input input-sm input-bordered flex items-center gap-2 flex-1 min-w-[200px] bg-base-200">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-50">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="text"
          className="grow"
          placeholder="Buscar aluno..."
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
        />
      </label>

      {/* Sort */}
      <select
        className="select select-sm select-bordered bg-base-200"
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
      <div className="join">
        {CONCEPTS.map(c => (
          <button
            key={c}
            className={`btn btn-sm join-item ${currentFilter === c ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setCurrentFilter(c)}
          >
            {c === 'all' ? 'Todos' : c}
          </button>
        ))}
      </div>
    </div>
  );
}
