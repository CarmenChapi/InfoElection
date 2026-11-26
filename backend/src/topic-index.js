import frenteAmplio from '../pe/topic-index/frente-amplio.json' with { type: 'json' };
import pp from '../pe/topic-index/pp.json' with { type: 'json' };
import psoe from '../pe/topic-index/psoe.json' with { type: 'json' };
import vox from '../pe/topic-index/vox.json' with { type: 'json' };

const indexes = new Map(Object.entries({ 'frente-amplio': frenteAmplio, pp, psoe, vox }));

export function normalize(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function programTopicIndex({ id, file, pageCount }) {
  const index = indexes.get(id);
  if (index && index.sourceFile === file && index.pageCount === pageCount && index.pageNumbering === 'physical_1_based') {
    return index;
  }
}

export function chunksByPage(index, categories) {
  if (!index || !categories.length) return {};
  const byId = new Map(index.chunks.map((chunk) => [chunk.id, chunk]));
  const ids = new Set(categories.flatMap((category) => index.topicIndex[category] ?? []));
  const chunks = [...ids].map((id) => byId.get(id)).filter((chunk) => chunk?.text);
  return Object.groupBy(chunks, ({ page }) => page);
}

const compact = (text) => normalize(text).replace(/[^\p{L}\p{N}]/gu, '');

function alignablePage(text) {
  let key = '';
  const offsets = [];
  for (const match of text.matchAll(/[\p{L}\p{N}]/gu)) {
    const normalized = compact(match[0]);
    key += normalized;
    for (let i = 0; i < normalized.length; i++) offsets.push(match.index);
  }
  return { key, offsets };
}

export function chunkRanges(text, chunks) {
  let page;
  return chunks.flatMap((chunk) => {
    const literalStart = text.indexOf(chunk.text);
    if (literalStart >= 0 && text.indexOf(chunk.text, literalStart + 1) < 0) {
      return [{ start: literalStart, end: literalStart + chunk.text.length }];
    }

    // The two PDF extractors split words and punctuation differently. Use the key only
    // to locate the range. Excerpts and citations always use the original page text.
    const key = compact(chunk.text);
    if (!key) return [];
    page ??= alignablePage(text);
    const start = page.key.indexOf(key);
    if (start < 0 || page.key.indexOf(key, start + 1) >= 0) return [];
    return [{ start: page.offsets[start], end: page.offsets[start + key.length] ?? text.length }];
  });
}
