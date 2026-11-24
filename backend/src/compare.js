import { extractProposals } from './analysis.js';
import { programPages, publicProgram } from './store.js';

const relatedTerms = {
  vivienda: ['alquiler', 'alquileres', 'hipoteca', 'hipotecas', 'viviendas', 'desahucio', 'desahucios'],
  sanidad: ['sanitario', 'sanitaria', 'hospital', 'hospitales', 'atencion primaria'],
  educacion: ['escuela', 'escuelas', 'colegio', 'colegios', 'educativo', 'educativa'],
  empleo: ['desempleo', 'contratacion', 'trabajadores', 'laboral', 'puestos de trabajo'],
  'medio ambiente': ['clima', 'emisiones', 'biodiversidad', 'contaminacion', 'cambio climatico'],
  pensiones: ['pension', 'pensionistas', 'jubilacion'],
};
const stopWords = new Set(['las', 'los', 'del', 'que', 'con', 'sin', 'para', 'por', 'sobre', 'una', 'sus']);

export function normalize(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function searchTerms(topic) {
  const normalized = normalize(topic);
  const words = normalized.match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  const terms = new Map();
  if (Object.hasOwn(relatedTerms, normalized)) {
    for (const term of relatedTerms[normalized]) terms.set(term, 1);
  }
  for (const word of words) {
    if (!stopWords.has(word)) terms.set(word, 2);
  }
  terms.set(normalized, 4);

  const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...terms].map(([text, weight]) => ({
    pattern: new RegExp(`(?<![\\p{L}\\p{N}])${escape(text)}(?![\\p{L}\\p{N}])`, 'gu'),
    weight,
  }));
}

function findExcerpts(pages, terms, mode) {
  const hits = [];
  const limit = mode === 'analysis' ? 6 : 4;
  const excerptLength = mode === 'analysis' ? 600 : 430;
  for (const { page, text } of pages) {
    if (!text) continue;
    const normalized = normalize(text);
    let score = 0;
    let strongestMatch;
    for (const { pattern, weight } of terms) {
      const matches = [...normalized.matchAll(pattern)];
      if (!matches.length) continue;
      score += weight * Math.min(matches.length, 3);
      if (!strongestMatch || weight > strongestMatch.weight) {
        strongestMatch = { index: matches[Math.floor(matches.length / 2)].index, weight };
      }
    }
    if (!strongestMatch) continue;

    const offset = Math.max(0, strongestMatch.index - Math.floor(excerptLength / 3));
    const start = offset ? Math.max(text.lastIndexOf(' ', offset) + 1, offset - 30) : 0;
    const limitIndex = start + excerptLength;
    const end = limitIndex < text.length ? Math.max(text.lastIndexOf(' ', limitIndex), limitIndex - 50) : text.length;
    hits.push({ page, text: text.slice(start, end).trim(), score: page < 7 ? score * 0.5 : score });
  }

  return hits.sort((a, b) => b.score - a.score || a.page - b.page)
    .slice(0, limit)
    .map(({ page, text }) => ({ page, text }));
}

export async function comparePrograms(programs, topic, mode) {
  const terms = searchTerms(topic);
  const results = await Promise.all(programs.map(async (program) => ({
    program: publicProgram(program),
    excerpts: findExcerpts(await programPages(program), terms, mode),
    proposals: [],
  })));

  if (mode === 'analysis') await extractProposals(topic, results);

  return { topic, mode, programs: results };
}
