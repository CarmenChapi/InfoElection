import '../src/env.js';
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { after, before, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import pg from 'pg';

const exec = promisify(execFile);
const statisticsPath = '/api/statistics/topics';
const migrationScript = fileURLToPath(new URL('../scripts/migrate.mjs', import.meta.url));
const serverScript = fileURLToPath(new URL('../src/server.js', import.meta.url));

async function readApiOrigin(server) {
  const output = createInterface({ input: server.stdout });
  for await (const line of output) {
    const port = line.match(/^InfoElection API listening on port (\d+)$/)?.[1];
    if (port) return `http://127.0.0.1:${port}`;
  }
  throw new Error('La API de prueba terminó antes de arrancar.');
}

const mockOpenAI = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const { input } = JSON.parse(Buffer.concat(chunks));
  const { topic, sources } = JSON.parse(input);
  res.setHeader('Content-Type', 'application/json');

  if (topic === 'Sanidad') {
    res.statusCode = 503;
    res.end(JSON.stringify({ error: { message: 'Fallo simulado de OpenAI' } }));
    return;
  }

  const documents = Object.fromEntries(sources.map(({ key }) => [key, []]));
  const analysis = { documents, summary: [], similarities: [], differences: [] };
  res.end(JSON.stringify({
    object: 'response',
    status: 'completed',
    output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(analysis) }] }],
  }));
});

describe('Estadísticas de temas con PostgreSQL', { timeout: 60_000 }, () => {
  const schema = `topic_statistics_test_${randomUUID().replaceAll('-', '')}`;
  let admin;
  let database;
  let schemaCreated = false;
  let dataDir;
  let api;
  let origin;
  let env;

  async function request(path, init, status = 200) {
    const response = await fetch(origin + path, { signal: AbortSignal.timeout(15_000), ...init });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result;
  }

  function compare(topic, { mode = 'excerpts', programIds = ['pp'], status = 200 } = {}) {
    return request('/api/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ programIds, topic, mode }),
    }, status);
  }

  before(async () => {
    const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
    assert(testDatabaseUrl, 'Configura TEST_DATABASE_URL con una base PostgreSQL de pruebas.');
    const scopedUrl = URL.parse(testDatabaseUrl);
    assert(scopedUrl, 'TEST_DATABASE_URL debe ser una URL de PostgreSQL válida.');

    admin = new pg.Client({ connectionString: testDatabaseUrl, connectionTimeoutMillis: 3000 });
    await admin.connect();
    await admin.query(`CREATE SCHEMA "${schema}"`);
    schemaCreated = true;

    const options = scopedUrl.searchParams.get('options');
    scopedUrl.searchParams.set('options', [options, `-c search_path=${schema}`].filter(Boolean).join(' '));
    database = new pg.Client({ connectionString: scopedUrl.href });
    await database.connect();
    const { rows } = await database.query('SELECT current_schema() AS schema');
    assert.equal(rows[0].schema, schema, 'Las consultas deben ejecutarse en el esquema aislado de prueba.');

    mockOpenAI.listen(0, '127.0.0.1');
    await once(mockOpenAI, 'listening');
    dataDir = await mkdtemp(join(tmpdir(), 'infoelection-stats-test-'));
    env = {
      ...process.env,
      DATABASE_URL: scopedUrl.href,
      DATABASE_URL_UNPOOLED: scopedUrl.href,
      DATA_DIR: dataDir,
      HOST: '127.0.0.1',
      PORT: '0',
      TRUST_PROXY: '0',
      OPENAI_API_KEY: 'clave-ficticia-de-prueba',
      OPENAI_BASE_URL: `http://127.0.0.1:${mockOpenAI.address().port}/v1`,
      OPENAI_DAILY_REQUEST_LIMIT: '10',
    };
    await exec(process.execPath, [migrationScript], { env, timeout: 15_000 });
    api = spawn(process.execPath, [serverScript], { env, stdio: ['ignore', 'pipe', 'inherit'] });
    origin = await readApiOrigin(api);
  });

  beforeEach(async () => {
    await database.query(`TRUNCATE TABLE "${schema}".topic_statistics`);
  });

  after(async () => {
    try {
      if (api && api.exitCode === null && api.signalCode === null) {
        const stopped = once(api, 'exit');
        api.kill();
        await stopped;
      }
      if (mockOpenAI.listening) await new Promise((resolve) => mockOpenAI.close(resolve));
      await database?.end();
      if (schemaCreated) await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      await admin?.end();
      if (dataDir) await rm(dataDir, { recursive: true, force: true });
    }
  });

  it('devuelve listas vacías cuando aún no hay consultas', async () => {
    assert.deepEqual(await request(statisticsPath), { topics: [] });
    assert.deepEqual(await request(statisticsPath + '/top?limit=3'), { topics: [] });
  });

  it('permite volver a aplicar la migración con datos existentes mediante la conexión directa', async () => {
    await database.query('INSERT INTO topic_statistics (topic) VALUES ($1)', ['vivienda']);
    await exec(process.execPath, [migrationScript], {
      env: { ...env, DATABASE_URL: 'postgresql://127.0.0.1:1/invalid' },
      timeout: 15_000,
    });
    const { topics } = await request(statisticsPath);
    assert.equal(topics.length, 1);
    assert.equal(topics[0].topic, 'vivienda');
    assert.equal(topics[0].total_searches, 0);
    assert(Number.isFinite(Date.parse(topics[0].updated_at)));
  });

  it('agrupa mayúsculas y espacios sin perder incrementos simultáneos', async () => {
    await database.query(`
      INSERT INTO topic_statistics (topic, updated_at) VALUES ($1, '2000-01-01T00:00:00Z')
    `, ['alquiler de vivienda']);

    await Promise.all(Array.from({ length: 10 }, (_, index) =>
      compare(index % 2 === 0 ? 'Alquiler de vivienda' : '  ALQUILER   DE VIVIENDA  '),
    ));

    const { topics } = await request(statisticsPath);
    assert.equal(topics.length, 1);
    assert.equal(topics[0].topic, 'alquiler de vivienda');
    assert.equal(topics[0].total_searches, 10);
    assert(Date.parse(topics[0].updated_at) > Date.parse('2000-01-01T00:00:00Z'));
  });

  it('cuenta las comparaciones completadas y excluye las que fallan', async () => {
    const excerpts = await compare('Vivienda');
    assert.equal(excerpts.analysis, undefined);
    assert(excerpts.programs[0].excerpts.length > 0);
    const analyzed = await compare('Vivienda', { mode: 'analysis' });
    assert.deepEqual(analyzed.analysis, { summary: [], similarities: [], differences: [] });
    await compare('Sanidad', { mode: 'analysis', status: 502 });
    await compare('Pensiones', { programIds: ['desconocido'], status: 404 });
    await compare(' ', { status: 400 });

    const { topics } = await request(statisticsPath);
    assert.deepEqual(topics.map(({ topic, total_searches }) => [topic, total_searches]), [['vivienda', 2]]);
  });

  it('ordena por frecuencia y nombre y devuelve el top 3 y el top 5', async () => {
    await database.query(`
      INSERT INTO topic_statistics (topic, total_searches)
      SELECT * FROM unnest($1::text[], $2::integer[])
    `, [['vivienda', 'sanidad', 'pensiones', 'educación', 'empleo', 'transporte'], [10, 4, 4, 3, 2, 1]]);

    const { topics } = await request(statisticsPath);
    assert.deepEqual(topics.map(({ topic }) => topic), [
      'vivienda', 'pensiones', 'sanidad', 'educación', 'empleo', 'transporte',
    ]);
    assert.deepEqual(await request(statisticsPath + '/top?limit=3'), { topics: topics.slice(0, 3) });
    assert.deepEqual(await request(statisticsPath + '/top'), { topics: topics.slice(0, 5) });
  });

  it('entrega comparaciones aunque el registro estadístico no esté disponible', async () => {
    await database.query('ALTER TABLE topic_statistics RENAME TO unavailable_topic_statistics');
    try {
      const result = await compare('Vivienda');
      assert(result.programs[0].excerpts.length > 0);
      const analysis = await compare('Vivienda', { mode: 'analysis' });
      assert.deepEqual(analysis.analysis, { summary: [], similarities: [], differences: [] });
      await request(statisticsPath + '/top', undefined, 503);
    } finally {
      await database.query('ALTER TABLE unavailable_topic_statistics RENAME TO topic_statistics');
    }
  });

  it('rechaza límites inválidos en la hotlist', async () => {
    for (const limit of ['0', '6', '3.5', 'abc', '3&limit=5']) {
      await request(statisticsPath + '/top?limit=' + limit, undefined, 400);
    }
  });
});
