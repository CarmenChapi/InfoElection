import topics from '../pe/topic-index/topics.json' with { type: 'json' };
import { chunkRanges, chunksByPage, normalize } from './topic-index.js';

const stopWords = new Set([
  'como', 'cual', 'cuales', 'con', 'del', 'dicen', 'dice', 'donde', 'formacion', 'formaciones',
  'las', 'los', 'para', 'partido', 'partidos', 'por', 'programa', 'programas', 'propone',
  'proponen', 'propuesta', 'propuestas', 'que', 'quien', 'sin', 'sobre', 'sus', 'una',
]);
const sentences = new Intl.Segmenter('es', { granularity: 'sentence' });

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

const dictionary = Object.entries(topics).map(([id, { keywords, synonyms = [], distinctMeanings = [] }]) => {
  const name = searchWords(id).join(' ');
  const category = dictionaryEntry([id, ...keywords, ...synonyms.flat()]);
  const groups = synonyms.map(dictionaryEntry);
  const broadTerms = new Set([name, ...groups.filter(({ phrases }) => phrases.includes(name)).flatMap(({ phrases }) => phrases)]);
  return { id, ...category, synonyms: groups, broadTerms, distinctMeanings };
});

export function createSearchQuery(topic) {
  const words = searchWords(topic);
  const meaningfulWords = words.filter((word) => word.length >= 3 && !stopWords.has(word));
  const phrase = words.join(' ');
  const matchesQuery = ({ patterns }) => patterns.some((pattern) => pattern.test(phrase));
  const matches = dictionary.filter(matchesQuery);
  const exclusions = [];
  const explicitBroadTerms = [];
  const focus = new Set(matches.flatMap(({ phrases, broadTerms, distinctMeanings }) => {
    const otherMeaning = distinctMeanings.some((meaning) => searchWords(meaning).some((word) => (
      word.length >= 3 && !broadTerms.has(word) && words.includes(word)
    )));
    if (otherMeaning) return distinctMeanings.map((meaning) => searchWords(meaning).join(' '));
    exclusions.push(...distinctMeanings.map((meaning) => wordPattern(searchWords(meaning).join(' '), 'gu')));

    const requested = phrases.filter((term) => !broadTerms.has(term) && wordPattern(term, 'u').test(phrase));
    if (!requested.length && [...broadTerms].some((term) => wordPattern(term, 'u').test(phrase))) {
      explicitBroadTerms.push(...broadTerms);
    }
    return requested.filter((term) => !requested.some((other) => other !== term && wordPattern(term, 'u').test(other)));
  }));
  if (focus.size) {
    for (const term of explicitBroadTerms) focus.add(term);
  }
  const terms = new Map(matches.flatMap(({ phrases }) => phrases.map((alias) => [alias, 1])));
  for (const word of meaningfulWords) terms.set(word, 2);
  for (const { phrases } of matches.flatMap(({ synonyms }) => synonyms.filter(matchesQuery))) {
    for (const synonym of phrases) terms.set(synonym, 3);
    if (phrases.some((term) => focus.has(term))) {
      for (const synonym of phrases) focus.add(synonym);
    }
  }
  for (const term of focus) terms.set(term, 4);
  if (phrase) terms.set(phrase, 5);
  return {
    categories: matches.map(({ id }) => id),
    focus: [...focus].map((term) => wordPattern(term, 'u')),
    exclusions,
    allowContext: !focus.size || meaningfulWords.length <= 1,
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
      const match = inRange[Math.floor(inRange.length / 2)];
      strongest = { index: match.index, end: match.index + match[0].length, weight };
    }
  }
  return strongest && { ...strongest, specificity, score };
}

function compareRank(a, b) {
  return b.weight - a.weight || b.specificity - a.specificity || b.score - a.score;
}

function searchableText(text, query) {
  let normalized = normalize(text);
  for (const pattern of query.exclusions) {
    // Keep source offsets valid when a word is used in a different sense.
    normalized = normalized.replace(pattern, (match) => ' '.repeat(match.length));
  }
  return normalized;
}

export function supportsQuery(text, query) {
  const normalized = searchableText(text, query);
  const patterns = query.focus.length ? query.focus : query.terms.map(({ pattern }) => pattern);
  return patterns.some((pattern) => normalized.search(pattern) >= 0);
}

function bestPageMatch(text, hits, indexedChunks) {
  let best = scoreRange(hits, 0, text.length);
  for (const { start, end } of chunkRanges(text, indexedChunks)) {
    const middle = Math.floor((start + end) / 2);
    const match = scoreRange(hits, start, end) ?? {
      index: middle, end: middle + 1, weight: 0, specificity: 0, score: 0,
    };
    // A topical tag helps rank a fragment, while the query wording sets its priority.
    match.score += 2;
    if (!best || compareRank(match, best) < 0) best = match;
  }
  return best;
}

function passageBounds(text, start, end, match, sectionStart, sectionEnd) {
  const breaks = [...sentences.segment(text.slice(sectionStart, sectionEnd))]
    .map(({ index }) => index + sectionStart);
  breaks.push(sectionEnd);
  return [
    breaks.find((index) => index >= start && index <= match.index) ?? start,
    breaks.findLast((index) => index >= match.end && index <= end) ?? end,
  ];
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
    const normalized = searchableText(text, query);
    const matches = query.terms.map(({ pattern, weight }) => ({ matches: [...normalized.matchAll(pattern)], weight }))
      .filter(({ matches }) => matches.length);
    const match = bestPageMatch(text, matches, indexedChunks[page] ?? []);
    if (!match) continue;

    const heading = located.findLast(({ offset }) => offset <= match.index);
    const sectionStart = heading?.offset ?? 0;
    const sectionEnd = located.find(({ offset }) => offset > match.index)?.offset ?? text.length;
    const section = heading ? heading.title : inheritedTitle;
    if (section === 'Índice' || section === 'Contenido') continue;
    const offset = Math.max(sectionStart, match.index - Math.floor(excerptLength / 3));
    const start = offset ? Math.max(sectionStart, text.lastIndexOf(' ', offset) + 1, offset - 30) : 0;
    const limitIndex = start + excerptLength;
    const end = limitIndex < sectionEnd ? Math.max(text.lastIndexOf(' ', limitIndex), limitIndex - 50) : sectionEnd;
    const [from, to] = passageBounds(text, start, end, match, sectionStart, sectionEnd);
    const passage = text.slice(from, to).trim();
    if (!passage) continue;
    const relevance = scoreRange(matches, from, to);
    const hasFocus = !query.focus.length || query.focus.some((pattern) => pattern.test(normalized.slice(from, to)));
    hits.push({
      page,
      text: passage,
      section: section ?? undefined,
      weight: relevance?.weight ?? 0,
      specificity: relevance?.specificity ?? 0,
      score: (relevance?.score ?? 0) * (page < 7 ? 0.5 : 1),
      direct: hasFocus && relevance?.weight >= 2,
    });
  }

  const direct = hits.filter((hit) => hit.direct);
  const related = mode === 'analysis'
    ? hits.filter((hit) => !query.focus.length && hit.weight === 1)
    : hits.filter((hit) => query.allowContext && hit.weight <= 1);
  return (direct.length ? direct : related).sort((a, b) => compareRank(a, b) || a.page - b.page)
    .slice(0, limit)
    .map(({ page, text, section }) => ({ page, text, section, ...(direct.length ? {} : { related: true }) }));
}
