import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createSearchQuery } from '../src/search.js';

test('el resumen solo usa asuntos literales de citas pertinentes y cotejadas', async (t) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'infoelection-analysis-test-'));
  t.after(() => rm(dataDir, { recursive: true, force: true }));
  const testEnvironment = {
    DATA_DIR: dataDir,
    OPENAI_API_KEY: 'test-key',
    OPENAI_BASE_URL: 'https://openai.test/v1',
    OPENAI_DAILY_REQUEST_LIMIT: '1',
  };
  for (const [name, value] of Object.entries(testEnvironment)) {
    const original = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (original === undefined) delete process.env[name];
      else process.env[name] = original;
    });
  }

  const accepted = 'Ampliaremos las ayudas al alquiler para familias con rentas bajas.';
  const second = 'Ampliaremos la oferta de alquiler público en los municipios pequeños.';
  const unrelated = 'Rehabilitaremos los inmuebles municipales y ampliaremos el presupuesto local.';
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (url) => {
    assert.equal(new URL(url).href, 'https://openai.test/v1/responses');
    calls++;
    const citations = {
      documento_1: [
        { page: 10, quote: accepted, subject: 'las ayudas al alquiler para familias con rentas bajas' },
        { page: 11, quote: second, subject: 'la oferta de alquiler público' },
        { page: 11, quote: unrelated, subject: 'los inmuebles municipales' },
        { page: 12, quote: second, subject: 'la bajada del alquiler a la mitad' },
      ],
      documento_2: [{ page: 15, quote: 'Duplicaremos las ayudas al alquiler cada año.', subject: 'las ayudas al alquiler' }],
    };
    return Response.json({
      object: 'response',
      status: 'completed',
      output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(citations) }] }],
    });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const { extractProposals } = await import('../src/analysis.js');
  const programs = [
    { program: { id: 'a' }, excerpts: [
      { page: 10, text: accepted, section: 'Vivienda' },
      { page: 11, text: unrelated },
      { page: 12, text: second },
    ], proposals: [] },
    { program: { id: 'b' }, excerpts: [{ page: 15, text: 'El alquiler ha subido durante los últimos años.' }], proposals: [] },
  ];
  const query = createSearchQuery('alquiler');
  await extractProposals('alquiler', programs, query);
  assert.deepEqual(programs[0].proposals.map(({ page, evidence }) => [page, evidence]), [[10, accepted], [12, second]]);
  assert.equal(programs[0].proposals[0].section, 'Vivienda');
  assert.equal(programs[0].summary, 'Las medidas encontradas abordan asuntos como «las ayudas al alquiler para familias con rentas bajas».');
  assert.deepEqual(programs[1].proposals, []);
  assert.equal(programs[1].summary, undefined);
  await extractProposals('alquiler', programs, query);
  assert.equal(calls, 1);
});
