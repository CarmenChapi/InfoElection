import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import manifest from '../pe/topic-index/manifest.json' with { type: 'json' };
import { listPrograms, pdfPath } from '../src/store.js';
import { programTopicIndex } from '../src/topic-index.js';

test('los PDF distribuidos coinciden con el catálogo y sus índices temáticos', async () => {
  const programs = listPrograms();
  assert.deepEqual(manifest.map(({ party }) => party).sort(), programs.map(({ id }) => id).sort());

  for (const program of programs) {
    const entry = manifest.find(({ party }) => party === program.id);
    const index = programTopicIndex(program);
    assert(index, `Índice incompatible con el catálogo de ${program.id}`);
    assert.equal(entry.file, program.file);
    assert.equal(entry.pages, program.pageCount);
    assert.equal(entry.chunks, index.chunks.length);

    const pdf = await readFile(pdfPath(program));
    assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.equal(createHash('sha256').update(pdf).digest('hex'), entry.sha256, `PDF distinto del indexado para ${program.id}`);
  }
});
