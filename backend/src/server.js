import './env.js';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { analysisAvailable } from './analysis.js';
import { comparePrograms } from './compare.js';
import { ApiError } from './pdf.js';
import { listPrograms, pdfPath, publicProgram } from './store.js';
import { listTopicStatistics, recordTopicSearch } from './topic-statistics.js';

const app = express();
const port = Number(process.env.PORT || 3001);
const production = process.env.NODE_ENV === 'production';
const origins = (process.env.CORS_ORIGIN || '').split(',').map((origin) => origin.trim()).filter(Boolean);

app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
app.use(cors({ origin: origins, methods: ['GET', 'HEAD', 'POST'], allowedHeaders: ['Content-Type'] }));
app.use(express.json({ limit: '16kb' }));
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});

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

app.get('/api/programs', (req, res) => {
  res.json({ programs: listPrograms().map(publicProgram), analysisAvailable });
});

app.get('/api/programs/:id/pdf', (req, res) => {
  const program = listPrograms().find(({ id }) => id === req.params.id);
  if (!program) throw new ApiError(404, 'No se encontró el programa.');
  res.sendFile(pdfPath(program));
});

app.get('/api/statistics/topics', async (req, res) => {
  res.json({ topics: await listTopicStatistics() });
});

app.get('/api/statistics/topics/top', async (req, res) => {
  const { limit = '5' } = req.query;
  if (typeof limit !== 'string' || !/^[1-5]$/.test(limit)) {
    throw new ApiError(400, 'El parámetro «limit» debe ser un entero entre 1 y 5.');
  }
  res.json({ topics: await listTopicStatistics(Number(limit)) });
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

  const catalog = listPrograms();
  const programs = programIds.map((id) => catalog.find((program) => program.id === id));
  if (programs.some((program) => !program)) throw new ApiError(404, 'No se encontró uno de los programas.');

  const result = await comparePrograms(programs, topic, mode);
  await recordTopicSearch(topic);
  res.json(result);
});

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada.' });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError) return res.status(error.status).json({ error: error.message });
  if (error.status === 413) return res.status(413).json({ error: 'La solicitud es demasiado grande.' });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'La solicitud contiene JSON inválido.' });
  console.error('API request failed:', error.code ?? error.name);
  res.status(500).json({ error: 'El servidor no pudo completar la solicitud.' });
});

const server = app.listen(port, process.env.HOST || (production ? '0.0.0.0' : '127.0.0.1'), (error) => {
  if (error) {
    console.error('InfoElection API could not start:', error.message);
    process.exitCode = 1;
  } else {
    console.log(`InfoElection API listening on port ${server.address().port}`);
  }
});
