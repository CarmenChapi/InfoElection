import topics from '../pe/topic-index/topics.json' with { type: 'json' };
import { chunkRanges, chunksByPage, normalize } from './topic-index.js';

const stopWords = new Set([
  'como', 'cual', 'cuales', 'con', 'del', 'donde', 'las', 'los', 'para', 'por', 'que',
  'quien', 'sin', 'sobre', 'sus', 'una',
]);

function searchWords(text) {
  return normalize(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}

function wordPattern(phrase, flags) {
  const words = phrase.replaceAll(' ', '[^\\p{L}\\p{N}]+');
  return new RegExp('(?<![\\p{L}\\p{N}])' + words + '(?![\\p{L}\\p{N}])', flags);
}

function dictionaryEntry(terms) {
  const phrases = [...new Set(terms.map((text) => searchWords(text).join(' ')).filter(Boolean))];
  return { phrases, patterns: phrases.map((phrase) => wordPattern(phrase, 'u')) };
}

const dictionary = Object.entries(topics).map(([id, { keywords, synonyms = [] }]) => {
  const category = dictionaryEntry([id, ...keywords, ...synonyms.flat()]);
  return { id, ...category, synonyms: synonyms.map(dictionaryEntry) };
});

export function createSearchQuery(topic) {
  const words = searchWords(topic);
  const phrase = words.join(' ');
  const matchesQuery = ({ patterns }) => patterns.some((pattern) => pattern.test(phrase));
  const matches = dictionary.filter(matchesQuery);
  const terms = new Map(matches.flatMap(({ phrases }) => phrases.map((alias) => [alias, 1])));
  for (const word of words) {
    if (word.length >= 3 && !stopWords.has(word)) terms.set(word, 2);
  }
  for (const { phrases } of matches.flatMap(({ synonyms }) => synonyms.filter(matchesQuery))) {
    for (const synonym of phrases) terms.set(synonym, 3);
  }
  if (phrase) terms.set(phrase, 4);
  return {
    categories: matches.map(({ id }) => id),
    terms: [...terms].map(([text, weight]) => ({ pattern: wordPattern(text, 'gu'), weight })),
  };
}

function scoreRange(hits, start, end) {
  let strongest;
  let specificity = 0;
  let score = 0;
  for (const { matches, weight } of hits) {
    const inRange = matches.filter((match) => match.index >= start && match.index + match[0].length <= end);
    if (!inRange.length) continue;
    score += weight * Math.min(inRange.length, 3);
    if (weight > 1) specificity++;
    if (!strongest || weight > strongest.weight) {
      strongest = { index: inRange[Math.floor(inRange.length / 2)].index, weight };
    }
  }
  return strongest && { ...strongest, specificity, score };
}

function compareRank(a, b) {
  return b.weight - a.weight || b.specificity - a.specificity || b.score - a.score;
}

function bestPageMatch(text, terms, indexedChunks) {
  const normalized = normalize(text);
  const hits = terms.map(({ pattern, weight }) => ({ matches: [...normalized.matchAll(pattern)], weight }))
    .filter(({ matches }) => matches.length);
  let best = scoreRange(hits, 0, normalized.length);
  for (const { start, end } of chunkRanges(text, indexedChunks)) {
    const match = scoreRange(hits, start, end) ?? {
      index: Math.floor((start + end) / 2), weight: 0, specificity: 0, score: 0,
    };
    // A topical tag helps rank a fragment, while the query wording sets its priority.
    match.score += 2;
    if (!best || compareRank(match, best) < 0) best = match;
  }
  return best;
}

export function findExcerpts(pages, query, { mode, sections = [], index } = {}) {
  const hits = [];
  const limit = mode === 'analysis' ? 6 : 4;
  const excerptLength = mode === 'analysis' ? 600 : 430;
  const sectionsByPage = Object.groupBy(sections, ({ page }) => page);
  const indexedChunks = chunksByPage(index, query.categories);
  let previousTitle;

  for (const { page, text } of pages) {
    // A null anchor marks a section boundary at the start of a PDF page.
    const headings = (sectionsByPage[page] ?? []).map(({ title, anchor = title }) => ({
      title,
      offset: anchor === null ? 0 : text.indexOf(anchor),
    })).sort((a, b) => a.offset - b.offset);
    const inheritedTitle = headings[0]?.offset < 0 ? undefined : previousTitle;
    const located = headings.filter(({ offset }) => offset >= 0);
    previousTitle = located.length ? located.at(-1).title : inheritedTitle;

    if (!text) continue;
    const match = bestPageMatch(text, query.terms, indexedChunks[page] ?? []);
    if (!match) continue;

    const heading = located.findLast(({ offset }) => offset <= match.index);
    const sectionStart = heading?.offset ?? 0;
    const sectionEnd = located.find(({ offset }) => offset > match.index)?.offset ?? text.length;
    const section = heading ? heading.title : inheritedTitle;
    const offset = Math.max(sectionStart, match.index - Math.floor(excerptLength / 3));
    const start = offset ? Math.max(sectionStart, text.lastIndexOf(' ', offset) + 1, offset - 30) : 0;
    const limitIndex = start + excerptLength;
    const end = limitIndex < sectionEnd ? Math.max(text.lastIndexOf(' ', limitIndex), limitIndex - 50) : sectionEnd;
    hits.push({
      page,
      text: text.slice(start, end).trim(),
      section: section ?? undefined,
      weight: match.weight,
      specificity: match.specificity,
      score: page < 7 ? match.score * 0.5 : match.score,
    });
  }

  return hits.sort((a, b) => compareRank(a, b) || a.page - b.page)
    .slice(0, limit)
    .map(({ page, text, section }) => ({ page, text, section }));
}
