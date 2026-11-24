import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError, extractPdf } from './pdf.js';

const bundledDir = fileURLToPath(new URL('../pe/', import.meta.url));
const dataDir = path.resolve(process.env.DATA_DIR || fileURLToPath(new URL('../data/', import.meta.url)));
const indexDir = path.join(dataDir, 'index');
const analysisBudgetPath = path.join(dataDir, 'analysis-budget.json');
const bundledPrograms = JSON.parse(await readFile(path.join(bundledDir, 'catalog.json'), 'utf8'));

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function writeJson(file, value) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(value), { flag: 'wx' });
    await rename(temporary, file);
  } finally {
    await unlink(temporary).catch(() => {});
  }
}

let budgetQueue = Promise.resolve();

export function reserveAnalysisCall(limit) {
  const reservation = budgetQueue.then(async () => {
    await mkdir(dataDir, { recursive: true });
    const now = Date.now();
    const cutoff = now - 24 * 60 * 60_000;
    const calls = (await readJson(analysisBudgetPath) ?? []).filter((timestamp) => timestamp > cutoff);
    if (calls.length >= limit) {
      throw new ApiError(429, 'Se alcanzó el límite de análisis con IA de las últimas 24 horas. Puedes seguir buscando fragmentos.');
    }
    await writeJson(analysisBudgetPath, [...calls, now]);
  });
  budgetQueue = reservation.catch(() => {});
  return reservation;
}

export function publicProgram({ file, ...program }) {
  return program;
}

export function listPrograms() {
  return bundledPrograms;
}

export function pdfPath(program) {
  return path.join(bundledDir, program.file);
}

// Share a single parser between concurrent requests and release each PDF before opening another.
let extractionQueue = Promise.resolve();
const activeIndexes = new Map();

export async function programPages(program) {
  if (!activeIndexes.has(program.id)) {
    const work = extractionQueue.then(async () => {
      await mkdir(indexDir, { recursive: true });
      const cachePath = path.join(indexDir, `${program.id}.json`);
      const source = pdfPath(program);
      const { size, mtimeMs } = await stat(source);
      const stamp = `1:${size}:${mtimeMs}`;
      const cached = await readJson(cachePath);
      if (cached?.stamp === stamp) return cached.pages;

      const { pages } = await extractPdf(await readFile(source));
      await writeJson(cachePath, { stamp, pages });
      return pages;
    }).finally(() => activeIndexes.delete(program.id));

    extractionQueue = work.catch(() => {});
    activeIndexes.set(program.id, work);
  }

  return activeIndexes.get(program.id);
}
