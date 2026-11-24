import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError, extractPdf } from './pdf.js';

const bundledDir = fileURLToPath(new URL('../pe/', import.meta.url));
const dataDir = path.resolve(process.env.DATA_DIR || fileURLToPath(new URL('../data/', import.meta.url)));
const uploadsDir = path.join(dataDir, 'uploads');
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

export async function listPrograms() {
  await mkdir(uploadsDir, { recursive: true });
  const files = await readdir(uploadsDir);
  const uploads = await Promise.all(files.filter((file) => file.endsWith('.json')).map(async (file) => {
    const record = await readJson(path.join(uploadsDir, file));
    return record.program;
  }));
  uploads.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  return [...bundledPrograms, ...uploads];
}

export function pdfPath(program) {
  return path.join(program.addedAt ? uploadsDir : bundledDir, program.file);
}

// Share a single parser between concurrent requests and release each PDF before opening another.
let extractionQueue = Promise.resolve();
const activeIndexes = new Map();

function enqueueExtraction(task) {
  const next = extractionQueue.then(task);
  extractionQueue = next.catch(() => {});
  return next;
}

export async function programPages(program) {
  if (program.addedAt) {
    const record = await readJson(path.join(uploadsDir, `${program.id}.json`));
    return record.pages;
  }

  if (!activeIndexes.has(program.id)) {
    const work = enqueueExtraction(async () => {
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

    activeIndexes.set(program.id, work);
  }

  return activeIndexes.get(program.id);
}

export function addProgram(buffer, { party, abbreviation, title, year }) {
  return enqueueExtraction(async () => {
    await mkdir(uploadsDir, { recursive: true });
    const id = createHash('sha256').update(buffer).digest('hex');
    const file = `${id}.pdf`;
    const recordPath = path.join(uploadsDir, `${id}.json`);
    if (await readJson(recordPath)) throw new ApiError(409, 'Este PDF ya está en el catálogo.');

    const { pageCount, pages } = await extractPdf(buffer);
    const program = { id, file, party, abbreviation, title, year, pageCount, color: 'slate', addedAt: new Date().toISOString() };
    await writeFile(pdfPath(program), buffer);
    try {
      await writeJson(recordPath, { program, pages });
    } catch (error) {
      await unlink(pdfPath(program)).catch(() => {});
      throw error;
    }
    return program;
  });
}
