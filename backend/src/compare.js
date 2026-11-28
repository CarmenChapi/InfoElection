import sectionIndex from '../pe/sections.json' with { type: 'json' };
import { analyzePrograms } from './analysis.js';
import { createSearchQuery, findExcerpts } from './search.js';
import { programPages, publicProgram } from './store.js';
import { programTopicIndex } from './topic-index.js';

export async function comparePrograms(programs, topic, mode) {
  const query = createSearchQuery(topic);
  const results = await Promise.all(programs.map(async (program) => ({
    program: publicProgram(program),
    excerpts: findExcerpts(await programPages(program), query, {
      mode,
      sections: sectionIndex[program.id],
      index: programTopicIndex(program),
    }),
    proposals: [],
  })));

  if (mode === 'analysis') {
    const analysis = await analyzePrograms(topic, results, query);
    return { topic, mode, programs: results, analysis };
  }
  return { topic, mode, programs: results };
}
