import { Columns2, FileText, LoaderCircle, Search, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { errorMessage, pdfUrl, programYear, request } from './api';
import type { Comparison, Mode, Program } from './api';

const suggestedTopics = ['Vivienda', 'Sanidad', 'Educación'];
const popularTopicLimit = 3;

export function ComparisonPanel({ programs, selected, toggle, busy, setBusy, analysisAvailable }: {
  programs: Program[];
  selected: string[];
  toggle: (id: string) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  analysisAvailable: boolean;
}) {
  const [topic, setTopic] = useState('');
  const [result, setResult] = useState<Comparison | null>(null);
  const [error, setError] = useState('');
  const [currentMode, setCurrentMode] = useState<Mode>('excerpts');
  const [popularTopics, setPopularTopics] = useState<string[]>([]);
  const [statisticsRevision, setStatisticsRevision] = useState(0);
  const ready = selected.length > 0 && topic.trim().length >= 2;
  const normalizedTopic = topic.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('es').normalize('NFC');
  const displayedTopics = popularTopics.length ? popularTopics : suggestedTopics;
  const resultsById = new Map(result?.programs.map((entry) => [entry.program.id, entry]));
  const orderedResults = programs.map(({ id }) => resultsById.get(id)).filter((entry) => entry !== undefined);

  useEffect(() => { setError(''); setResult(null); }, [selected, topic]);

  useEffect(() => {
    const controller = new AbortController();
    request<{ topics: { topic: string }[] }>(`/statistics/topics/top?limit=${popularTopicLimit}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(({ topics }) => {
        if (!controller.signal.aborted) setPopularTopics(topics.slice(0, popularTopicLimit).map(({ topic }) => topic));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [statisticsRevision]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const mode: Mode = submitter?.getAttribute('value') === 'analysis' ? 'analysis' : 'excerpts';
    if (!ready || busy || (mode === 'analysis' && !analysisAvailable)) return;

    setBusy(true);
    setCurrentMode(mode);
    setError('');
    setResult(null);
    const programIds = programs.map(({ id }) => id).filter((id) => selected.includes(id));
    try {
      setResult(await request<Comparison>('/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ programIds, topic, mode }),
      }));
      setStatisticsRevision((revision) => revision + 1);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="comparar" className="comparison-section" aria-labelledby="compare-title">
      <div className="section-heading">
        <div className="section-heading-icon"><Columns2 size={22} aria-hidden="true" /></div>
        <div>
          <h2 className="section-title" id="compare-title">Comparar propuestas</h2>
          <p className="muted mt-1">Elige un tema y desmarca los programas que quieras excluir.</p>
        </div>
      </div>
      <form onSubmit={submit} className="comparison-form mt-6">
        <fieldset className="grid gap-5" disabled={busy}>
          <div>
            <div className="field-label" id="parties-label">Programas <span className="field-count">{selected.length} de 4</span></div>
            <div role="group" aria-labelledby="parties-label" className="flex flex-wrap gap-2 mt-3">
              {programs.map((program) => (
                <label className="choice" key={program.id} title={`${program.party} · ${program.title}`}>
                  <input type="checkbox" checked={selected.includes(program.id)}
                    disabled={selected.length >= 4 && !selected.includes(program.id)} onChange={() => toggle(program.id)} />
                  {program.abbreviation} · {program.year ?? 'Año sin identificar'}
                </label>
              ))}
              {!programs.length && <p className="muted">El catálogo aún no está disponible.</p>}
            </div>
          </div>
          <div>
            <label htmlFor="topic" className="field-label">Tema de consulta</label>
            <input id="topic" className="input mt-2" placeholder="Por ejemplo, alquiler de vivienda" value={topic}
              onChange={(event) => setTopic(event.currentTarget.value)} required minLength={2} maxLength={80} />
            <div className="mt-3">
              <p id="suggested-topics-label" className="field-label">
                {popularTopics.length ? 'Temas más consultados' : 'Temas sugeridos'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-labelledby="suggested-topics-label">
                {displayedTopics.map((name) => <button type="button" className="topic-chip"
                  aria-pressed={normalizedTopic === name.toLocaleLowerCase('es')} onClick={() => setTopic(name)} key={name}>{name}</button>)}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button className="button button-primary" type="submit" value="excerpts" disabled={!ready || busy}>
              {busy && currentMode === 'excerpts' ? <LoaderCircle size={18} className="animate-spin" /> : <Search size={18} />}
              {busy && currentMode === 'excerpts' ? 'Buscando…' : 'Buscar fragmentos'}
            </button>
            <button className="button button-secondary" type="submit" value="analysis" disabled={!ready || !analysisAvailable || busy}
              aria-describedby={analysisAvailable ? undefined : 'analysis-status'}>
              {busy && currentMode === 'analysis' ? <LoaderCircle size={18} className="animate-spin" /> : <Sparkles size={18} />}
              {busy && currentMode === 'analysis' ? 'Analizando…' : 'Analizar con IA'}
            </button>
          </div>
        </fieldset>
        {!analysisAvailable && <p id="analysis-status" className="muted text-sm mt-3">El análisis con IA está desactivado en el servidor.</p>}
        {error && <p role="alert" className="notice notice-error mt-4">{error}</p>}
      </form>
      <div aria-live="polite" aria-busy={busy}>
        {result && (
          <div className="mt-7">
            <h3 className="results-title">{result.mode === 'analysis' ? 'Propuestas citadas' : 'Fragmentos'} sobre «{result.topic}»</h3>
            <div className="grid gap-4 mt-4 md:grid-cols-2">
              {orderedResults.map(({ program, excerpts, proposals }) => (
                <article key={program.id} className="result-card">
                  <div className="flex items-center gap-3">
                    <span className="party-mark">{program.abbreviation}</span>
                    <div className="min-w-0 break-words">
                      <h4 className="font-extrabold">{program.party}</h4>
                      <p className="muted text-sm">{program.title} · {programYear(program)}</p>
                    </div>
                  </div>
                  {result.mode === 'analysis' && excerpts.length > 0 && (
                    proposals.length > 0
                      ? <ul className="sources">{proposals.map(({ page, evidence, section }) => (
                        <li key={`${page}-${evidence}`}>
                          <blockquote>«{evidence}»</blockquote>
                          <ExcerptSource program={program} page={page} section={section} />
                        </li>
                      ))}</ul>
                      : <p className="muted mt-4">No se encontró una propuesta explícita y verificable en los fragmentos relacionados con el tema.</p>
                  )}
                  {excerpts.length ? (
                    result.mode === 'analysis'
                      ? <details className="mt-4"><summary>Fragmentos consultados</summary><Excerpts program={program} excerpts={excerpts} /></details>
                      : <Excerpts program={program} excerpts={excerpts} />
                  ) : <p className="muted mt-4">No se encontró información sobre «{result.topic}» en el texto consultable de este programa.</p>}
                </article>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function ExcerptSource({ program, page, section }: { program: Program; page: number; section?: string }) {
  return <div className="mt-2">
    {section && <p className="text-sm"><span className="muted">Sección</span> <span className="font-semibold">«{section}»</span></p>}
    <a className="text-link" href={pdfUrl(program.id, page)} target="_blank" rel="noreferrer"
      aria-label={`Página ${page} del PDF «${program.title}». ${programYear(program)}`}>
      <FileText size={16} aria-hidden="true" /> Página {page} del PDF original
    </a>
  </div>;
}

function Excerpts({ program, excerpts }: { program: Program; excerpts: Comparison['programs'][number]['excerpts'] }) {
  return <ul className="sources">
    {excerpts.map(({ page, text, section }) => <li key={page}>
      <blockquote>{text}</blockquote><ExcerptSource program={program} page={page} section={section} />
    </li>)}
  </ul>;
}
