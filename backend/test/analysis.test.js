import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createSearchQuery } from '../src/search.js';

test('el análisis sintetiza y compara en una sola llamada usando citas cotejadas', async (t) => {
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
  const otherParty = 'Aprobaremos ayudas al alquiler para jóvenes menores de 30 años.';
  const amount = 'Estableceremos una ayuda al alquiler de 200 euros.';
  const unrelated = 'Rehabilitaremos los inmuebles municipales y ampliaremos el presupuesto local.';
  const firstMeasure = 'Ampliar las ayudas al alquiler para familias de rentas bajas.';
  const proposalRef = (number, proposal) => ({ document: `documento_${number}`, proposal });
  const first = proposalRef(1, 1);
  const third = proposalRef(1, 3);
  const other = proposalRef(2, 1);
  const summary = 'Las medidas encontradas amplían las ayudas al alquiler y la oferta de alquiler público.';
  const similarity = 'Ambos programas proponen ayudas al alquiler.';
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    assert.equal(new URL(url).href, 'https://openai.test/v1/responses');
    const body = JSON.parse(options.body);
    const input = JSON.parse(body.input);
    assert.deepEqual(input.sources.map(({ key }) => key), ['documento_1', 'documento_2', 'documento_3']);
    assert.equal(body.store, false);
    assert.equal(body.text.format.strict, true);
    calls++;
    const output = {
      documents: {
        documento_1: [
          { page: 10, quote: accepted, text: firstMeasure },
          { page: 11, quote: second, text: 'Ampliar el alquiler público en municipios pequeños.' },
          { page: 12, quote: second, text: 'Ofrecer más viviendas de alquiler público en municipios pequeños.' },
          { page: 11, quote: unrelated, text: 'Rehabilitar edificios municipales.' },
          { page: 13, quote: amount, text: 'Ofrecer una ayuda al alquiler de 300 euros.' },
          { page: 10, quote: accepted, text: firstMeasure },
        ],
        documento_2: [{ page: 15, quote: otherParty, text: 'Crear ayudas al alquiler para menores de 30 años.' }],
        documento_3: [{ page: 21, quote: 'Duplicaremos las ayudas al alquiler cada año.', text: 'Duplicar las ayudas al alquiler.' }],
      },
      summary: [
        { text: summary, references: [first, third] },
        { text: 'Cita de la página equivocada.', references: [proposalRef(1, 2)] },
        { text: 'Cita fuera del tema.', references: [proposalRef(1, 4)] },
        { text: 'Se ofrece una ayuda de 300 euros.', references: [first] },
        { text: 'Una cita comprobada no basta si otra es inventada.', references: [first, proposalRef(3, 1)] },
        { text: 'documento_3 promete ayudas al alquiler.', references: [first] },
        { text: 'Texto sin referencia.', references: [] },
        { text: 'Referencia nula.', references: [null] },
      ],
      similarities: [
        { text: 'Una coincidencia exige dos programas.', references: [first, third] },
        { text: similarity, references: [first, other, first] },
      ],
      differences: [
        { text: 'Documento_1 se dirige a familias de rentas bajas y documento_2 a menores de 30 años.', references: [first, other] },
        { text: 'Un programa carece de propuestas de alquiler.', references: [first, proposalRef(3, 1)] },
      ],
    };
    return Response.json({
      object: 'response',
      status: 'completed',
      output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(output) }] }],
    });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const { analyzePrograms } = await import('../src/analysis.js');
  const programs = [
    { program: { id: 'a', abbreviation: 'A' }, excerpts: [
      { page: 10, text: accepted, section: 'Vivienda' },
      { page: 11, text: unrelated },
      { page: 12, text: second },
      { page: 13, text: amount },
    ], proposals: [] },
    { program: { id: 'b', abbreviation: 'B' }, excerpts: [{ page: 15, text: otherParty }], proposals: [] },
    { program: { id: 'c', abbreviation: 'C' }, excerpts: [{ page: 21, text: 'El alquiler ha subido durante los últimos años.' }], proposals: [] },
    { program: { id: 'd', abbreviation: 'D' }, excerpts: [], proposals: [] },
  ];
  const query = createSearchQuery('alquiler');
  const [analysis, concurrent] = await Promise.all([
    analyzePrograms('alquiler', programs, query),
    analyzePrograms('alquiler', structuredClone(programs).reverse(), query),
  ]);
  assert.deepEqual(programs[0].proposals.map(({ page, evidence }) => [page, evidence]), [[10, accepted], [12, second]]);
  assert.equal(programs[0].proposals[0].section, 'Vivienda');
  assert.equal(programs[0].proposals[0].text, firstMeasure);
  assert.deepEqual(programs[2].proposals, []);
  assert.deepEqual(programs[3].proposals, []);
  const comparisonReferences = [{ programId: 'a', page: 10 }, { programId: 'b', page: 15 }];
  assert.deepEqual(analysis, {
    summary: [{ text: summary, references: [{ programId: 'a', page: 10 }, { programId: 'a', page: 12 }] }],
    similarities: [{ text: similarity, references: comparisonReferences }],
    differences: [{
      text: 'A se dirige a familias de rentas bajas y B a menores de 30 años.',
      references: comparisonReferences,
    }],
  });
  assert.deepEqual(concurrent, analysis);
  assert.deepEqual(await analyzePrograms('alquiler', programs, query), analysis);
  assert.deepEqual(await analyzePrograms('alquiler', [programs[3]], query), { summary: [], similarities: [], differences: [] });
  assert.equal(calls, 1);
});
