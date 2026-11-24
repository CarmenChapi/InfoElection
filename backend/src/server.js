import './env.js';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { analysisAvailable } from './analysis.js';
import { comparePrograms } from './compare.js';
import { ApiError, maxFileSize } from './pdf.js';
import { addProgram, listPrograms, pdfPath, publicProgram } from './store.js';

const app = express();
const port = Number(process.env.PORT || 3001);
const production = process.env.NODE_ENV === 'production';
const uploadsEnabled = process.env.ALLOW_UPLOADS === 'true' || (!production && process.env.ALLOW_UPLOADS !== 'false');
const origins = (process.env.CORS_ORIGIN || '').split(',').map((origin) => origin.trim()).filter(Boolean);

app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
app.use(cors({ origin: origins, methods: ['GET', 'HEAD', 'POST'], allowedHeaders: ['Content-Type'] }));
app.use(express.json({ limit: '16kb' }));
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});

const upload = multer({ limits: { fileSize: maxFileSize, files: 1, fields: 4, fieldSize: 512 } });

function throttle(limit, minutes, options = {}) {
  return rateLimit({
    limit,
    windowMs: minutes * 60_000,
    legacyHeaders: false,
    standardHeaders: 'draft-8',
    message: { error: 'Has alcanzado el límite temporal de solicitudes. Inténtalo más tarde.' },
    ...options,
  });
}

const perClientAnalysisLimit = throttle(5, 15, { skip: (req) => req.body?.mode !== 'analysis' });

function field(value, label, max, min = 1) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    throw new ApiError(400, `El campo «${label}» debe tener entre ${min} y ${max} caracteres.`);
  }
  return value.trim();
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/programs', async (req, res) => {
  res.json({ programs: (await listPrograms()).map(publicProgram), analysisAvailable, uploadsEnabled });
});

app.get('/api/programs/:id/pdf', async (req, res) => {
  const program = (await listPrograms()).find(({ id }) => id === req.params.id);
  if (!program) throw new ApiError(404, 'No se encontró el programa.');
  res.sendFile(pdfPath(program));
});

function requireUploads(req, res, next) {
  if (!uploadsEnabled) return next(new ApiError(403, 'La subida de programas está desactivada.'));
  next();
}

app.post('/api/programs', requireUploads, throttle(8, 15), upload.single('pdf'), async (req, res) => {
  if (!req.file) throw new ApiError(400, 'Selecciona un archivo PDF.');
  const year = typeof req.body.year === 'string' ? req.body.year.trim() : '';
  if (!/^[1-9][0-9]{3}$/.test(year)) {
    throw new ApiError(400, 'Indica el año del programa con cuatro cifras.');
  }
  const program = await addProgram(req.file.buffer, {
    party: field(req.body.party, 'partido', 100),
    abbreviation: field(req.body.abbreviation, 'siglas', 12).toUpperCase(),
    title: field(req.body.title, 'título', 140),
    year: Number(year),
  });
  res.status(201).json({ program: publicProgram(program) });
});

app.post('/api/compare', throttle(30, 5), perClientAnalysisLimit, async (req, res) => {
  const { programIds, topic: inputTopic, mode = 'excerpts' } = req.body ?? {};
  const topic = field(inputTopic, 'tema', 80, 2);
  if (!Array.isArray(programIds) || programIds.length < 1 || programIds.length > 4 ||
    new Set(programIds).size !== programIds.length || programIds.some((id) => typeof id !== 'string')) {
    throw new ApiError(400, 'Selecciona entre uno y cuatro programas distintos.');
  }
  if (!['analysis', 'excerpts'].includes(mode)) throw new ApiError(400, 'Modo de consulta inválido.');
  if (mode === 'analysis' && !analysisAvailable) {
    throw new ApiError(503, 'El análisis con IA está desactivado en el servidor.');
  }

  const catalog = await listPrograms();
  const programs = programIds.map((id) => catalog.find((program) => program.id === id));
  if (programs.some((program) => !program)) throw new ApiError(404, 'No se encontró uno de los programas.');

  res.json(await comparePrograms(programs, topic, mode));
});

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada.' });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError) return res.status(error.status).json({ error: error.message });
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'El PDF supera los 20 MB.' });
    return res.status(400).json({ error: 'El formulario de subida es inválido.' });
  }
  if (error.status === 413) return res.status(413).json({ error: 'La solicitud es demasiado grande.' });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'La solicitud contiene JSON inválido.' });
  console.error('API request failed:', error.code ?? error.name);
  res.status(500).json({ error: 'El servidor no pudo completar la solicitud.' });
});

app.listen(port, process.env.HOST || (production ? '0.0.0.0' : '127.0.0.1'), (error) => {
  if (error) {
    console.error('InfoElection API could not start:', error.message);
    process.exitCode = 1;
  } else {
    console.log(`InfoElection API listening on port ${port}`);
  }
});
