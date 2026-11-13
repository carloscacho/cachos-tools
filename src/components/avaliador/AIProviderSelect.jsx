'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { fetchAIProviders, getAIProvider, setAIProvider, AI_PROVIDER_EVENT } from '@/utils/aiClient';

function subscribe(cb) {
  window.addEventListener(AI_PROVIDER_EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(AI_PROVIDER_EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}

/**
 * Seletor do provedor de IA (Claude via assinatura ou OmniRoute).
 * A escolha vale para todos os avaliadores.
 */
export default function AIProviderSelect() {
  const stored = useSyncExternalStore(subscribe, getAIProvider, () => '');
  const [info, setInfo] = useState(null);

  useEffect(() => {
    let alive = true;
    fetchAIProviders().then(d => { if (alive) setInfo(d); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!info) return null;
  const current = stored || info.default;
  const claude = info.providers.claude;
  const omni = info.providers.omniroute;

  return (
    <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
      <span className="font-bold uppercase tracking-wider">Motor</span>
      <select
        className="text-xs px-2 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
        value={current}
        onChange={(e) => setAIProvider(e.target.value)}
      >
        <option value="claude" disabled={!claude.available}>
          {claude.label}{claude.available ? '' : ' (Claude Code não encontrado)'}
        </option>
        <option value="omniroute" disabled={!omni.available}>
          {omni.label}{omni.available ? '' : ' (sem chave)'}
        </option>
      </select>
    </label>
  );
}
