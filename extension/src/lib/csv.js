/**
 * CSV simples com ";" (formato usado pelo Cacho's Tools e pelo Excel em pt-BR).
 */

/** Linhas não vazias, sem \r. */
export function csvLines(text) {
  return String(text || '')
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .filter(line => line.trim() !== '');
}

/** Linhas de dados (sem cabeçalho) já divididas por ";". */
export function csvRows(text, separator = ';') {
  const lines = csvLines(text);
  if (lines.length < 2) throw new Error('O CSV parece estar vazio ou não tem dados suficientes.');
  return lines.slice(1).map(line => line.split(separator));
}

/** Gera CSV com aspas em todas as células (seguro para ";" e quebras de linha). */
export function toCsv(headers, rows) {
  const cell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  return [headers, ...rows].map(row => row.map(cell).join(';')).join('\r\n');
}

/** Gera CSV sem aspas (formato que os parsers simples do sistema esperam). */
export function toPlainCsv(headers, rows) {
  const clean = (value) => String(value ?? '').replace(/[;\r\n]+/g, ' ').trim();
  return [headers, ...rows].map(row => row.map(clean).join(';')).join('\r\n');
}

export function normalizeText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}
