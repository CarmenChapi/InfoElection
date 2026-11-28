import {
  BriefcaseBusiness, ChevronDown, Columns2, FileText, Globe, GraduationCap, HeartPulse,
  House, Leaf, LoaderCircle, ReceiptText, Search, Sparkles, Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { errorMessage, pdfUrl, programYear, request } from './api';
import type { Comparison, Mode, Program } from './api';

const suggestedTopics = [
  { name: 'Vivienda', icon: House },
  { name: 'Sanidad', icon: HeartPulse },
  { name: 'Empleo', icon: BriefcaseBusiness },
  { name: 'Educación', icon: GraduationCap },
  { name: 'Pensiones', icon: Wallet },
  { name: 'Impuestos', icon: ReceiptText },
  { name: 'Inmigración', icon: Globe },
  { name: 'Medio ambiente', icon: Leaf },
];
const topicIcons = new Map(suggestedTopics.map(({ name, icon }) => [name.toLocaleLowerCase('es'), icon]));
const popularTopicLimit = 3;
type ProgramResult = Comparison['programs'][number];
type Sources = ProgramResult['excerpts'];

export function ComparisonPanel({ programs, selected, toggle, busy, setBusy, catalogLoading, analysisAvailable }: {
  programs: Program[];
  selected: string[];
  toggle: (id: string) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  catalogLoading: boolean;
  analysisAvailable: boolean;
}) {
  const [topic, setTopic] = useState('');
  const [result, setResult] = useState<Comparison | null>(null);
  const [error, setError] = useState('');
  const [currentMode, setCurrentMode] = useState<Mode>('excerpts');
  const [popularTopics, setPopularTopics] = useState<string[]>([]);
  const [completedQueries, setCompletedQueries] = useState(0);
  const topicLength = topic.trim().length;
  const ready = selected.length > 0 && topicLength >= 2 && topicLength <= 80;
  const normalizedTopic = topic.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('es').normalize('NFC');
  const displayedTopics = popularTopics.length ? popularTopics : suggestedTopics.map(({ name }) => name);
  const resultsById = new Map(result?.programs.map((entry) => [entry.program.id, entry]));
  const orderedResults = programs.map(({ id }) => resultsById.get(id)).filter((entry) => entry !== undefined);
  const previousResult = result !== null && (
    busy || Boolean(error) || result.topic !== topic.trim() ||
    result.programs.length !== selected.length ||
    result.programs.some(({ program }) => !selected.includes(program.id))
  );
  const catalogStatus = catalogLoading ? 'Cargando programas…'
    : programs.length > 0 && !analysisAvailable ? 'El análisis con IA no está disponible. Puedes buscar fragmentos.' : '';
  let queryStatus = '';
  if (busy) {
    queryStatus = currentMode === 'analysis' ? 'Seleccionando citas de los programas…' : 'Buscando fragmentos en los programas…';
    if (previousResult) queryStatus += ' Se muestran los resultados de la consulta anterior.';
  } else if (previousResult) {
    queryStatus = 'Se muestran los resultados de la consulta anterior.';
  } else if (result) {
    const count = orderedResults.length;
    queryStatus = `Consulta completada. ${count} ${count === 1 ? 'programa consultado' : 'programas consultados'}.`;
  }

  useEffect(() => { setError(''); }, [selected, topic]);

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
  }, [completedQueries]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void compare('excerpts');
  }

  async function compare(mode: Mode) {
    if (!ready || busy || (mode === 'analysis' && !analysisAvailable)) return;

    setBusy(true);
    setCurrentMode(mode);
    setError('');
    const programIds = programs.map(({ id }) => id).filter((id) => selected.includes(id));
    try {
      setResult(await request<Comparison>('/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ programIds, topic, mode }),
      }));
      setCompletedQueries((count) => count + 1);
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
          <h2 className="section-title" id="compare-title">¿Qué proponen los partidos?</h2>
          <p className="muted mt-1">Escribe un tema o elige uno sugerido.</p>
        </div>
      </div>
      <form onSubmit={submit} className="mt-5">
        <fieldset className="grid min-w-0 gap-5">
          <div>
            <label htmlFor="topic" className="field-label">¿Qué tema te interesa?</label>
            <div className="comparison-query mt-2">
              <div className="relative min-w-0">
                <Search className="comparison-query-icon" size={17} aria-hidden="true" />
                <input id="topic" className="input" placeholder="Ej. alquiler de vivienda o pensiones" value={topic}
                  onChange={(event) => setTopic(event.currentTarget.value)} readOnly={busy} required minLength={2} maxLength={80} />
              </div>
              <div className="comparison-actions">
                <button className="button button-secondary" type="button" onClick={() => void compare('analysis')}
                  disabled={!ready || !analysisAvailable} aria-disabled={busy || undefined}
                  aria-describedby={catalogStatus ? 'comparison-modes analysis-status' : 'comparison-modes'}>
                  {busy && currentMode === 'analysis' ? <LoaderCircle size={18} className="animate-spin" /> : <Sparkles size={18} />}
                  {busy && currentMode === 'analysis' ? 'Comparando…' : 'Comparar con IA'}
                </button>
                <button className="button button-outline" type="submit" disabled={!ready} aria-disabled={busy || undefined}
                  aria-describedby="comparison-modes">
                  {busy && currentMode === 'excerpts' ? <LoaderCircle size={18} className="animate-spin" /> : <Search size={18} />}
                  {busy && currentMode === 'excerpts' ? 'Buscando…' : 'Buscar fragmentos'}
                </button>
              </div>
            </div>
            <p id="comparison-modes" className="muted mt-2 text-sm">
              <strong>Comparar con IA</strong> selecciona hasta tres citas por programa. <strong>Buscar fragmentos</strong> muestra los pasajes recuperados del PDF.
            </p>
            {catalogStatus && <p id="analysis-status" className="muted mt-2 text-sm" role="status">{catalogStatus}</p>}
            <div className="mt-3">
              <p id="suggested-topics-label" className="field-label">
                {popularTopics.length ? 'Temas más consultados' : 'Temas sugeridos'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-labelledby="suggested-topics-label">
                {displayedTopics.map((name) => {
                  const key = name.toLocaleLowerCase('es');
                  const Icon = topicIcons.get(key);
                  return <button type="button" className="topic-chip" aria-pressed={normalizedTopic === key} disabled={busy}
                    onClick={() => setTopic(name)} key={name}>{Icon && <Icon size={15} aria-hidden="true" />}{name}</button>;
                })}
              </div>
            </div>
          </div>
          {programs.length ? (
            <details className="comparison-selection">
              <summary>
                <span role="status">{selected.length} de {programs.length} programas seleccionados</span>
                <span className="comparison-selection-toggle">Cambiar selección <ChevronDown size={16} aria-hidden="true" /></span>
              </summary>
              <div role="group" aria-label="Partidos incluidos" className="flex flex-wrap gap-2 mt-2">
                {programs.map((program) => (
                  <label className="choice" key={program.id} title={`${program.party} · ${program.title}`}>
                    <input type="checkbox" checked={selected.includes(program.id)} aria-label={`${program.party} · ${programYear(program)}`}
                      disabled={busy || (selected.length >= 4 && !selected.includes(program.id))} onChange={() => toggle(program.id)} />
                    {program.abbreviation}
                  </label>
                ))}
              </div>
            </details>
          ) : !catalogLoading && <p className="muted text-sm">El catálogo aún no está disponible.</p>}
        </fieldset>
        {error && <p role="alert" className="notice notice-error mt-4">{error}</p>}
        <p className="comparison-source-note muted"><FileText size={15} aria-hidden="true" /> Cotejamos las citas con el texto del PDF y enlazamos a la página original.</p>
      </form>
      <div className="comparison-feedback">
        <p className="muted" role="status">{queryStatus}</p>
        {result && <a className="text-link" href="#resultados-comparacion">Ir a resultados</a>}
      </div>
      {result && (
        <section className="mt-6" aria-labelledby="resultados-comparacion">
          <h3 id="resultados-comparacion" className="results-title" tabIndex={-1}>
            {result.mode === 'analysis' ? 'Propuestas citadas' : 'Fragmentos'} sobre «{result.topic}»
          </h3>
          {orderedResults.length > 1 && (
            <nav className="result-navigation" aria-label="Resultados por formación">
              {orderedResults.map(({ program }) => (
                <a key={program.id} href={`#resultado-${program.id}`} aria-label={`Ir al resultado de ${program.party}`}>
                  {program.abbreviation}
                </a>
              ))}
            </nav>
          )}
          <div key={completedQueries} className="mt-4 grid gap-4 md:grid-cols-2">
            {orderedResults.map((entry) => <ResultCard key={entry.program.id} entry={entry} mode={result.mode} />)}
          </div>
        </section>
      )}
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

function ResultCard({ entry, mode }: { entry: ProgramResult; mode: Mode }) {
  const { program, excerpts, proposals } = entry;
  const citations = mode === 'analysis' ? proposals.map(({ page, evidence, section }) => ({ page, text: evidence, section })) : [];
  return <article id={`resultado-${program.id}`} className="result-card" tabIndex={-1} aria-labelledby={`resultado-titulo-${program.id}`}>
    <div className="flex items-center gap-3">
      <span className="party-mark">{program.abbreviation}</span>
      <div className="min-w-0 break-words">
        <h4 id={`resultado-titulo-${program.id}`} className="font-extrabold">{program.party}</h4>
        <p className="muted text-sm">{program.title} · {programYear(program)}</p>
      </div>
    </div>
    {excerpts.length === 0 ? (
      <div className="mt-4">
        <p className="muted">La búsqueda devolvió 0 fragmentos para este tema en este programa.</p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
          <a className="text-link" href="#topic">Probar otra expresión</a>
          <a className="text-link" href={pdfUrl(program.id)} target="_blank" rel="noreferrer"
            aria-label={`Abrir programa completo de ${program.party}`}>
            <FileText size={16} aria-hidden="true" /> Abrir programa completo
          </a>
        </div>
      </div>
    ) : (
      <>
        {mode === 'analysis' && !citations.length && (
          <p className="muted mt-4">El análisis devolvió 0 citas cotejadas. Estos son los fragmentos consultados.</p>
        )}
        <SourcePreview program={program} sources={citations.length ? citations : excerpts} quoted={citations.length > 0} />
        {citations.length > 0 && (
          <details className="mt-3">
            <summary>Fragmentos consultados ({excerpts.length})</summary>
            <SourceList program={program} sources={excerpts} />
          </details>
        )}
      </>
    )}
  </article>;
}

function SourcePreview({ program, sources, quoted }: { program: Program; sources: Sources; quoted: boolean }) {
  return <>
    <SourceList program={program} sources={sources.slice(0, 1)} quoted={quoted} />
    {sources.length > 1 && (
      <details className="mt-3">
        <summary>Ver más {quoted ? 'citas' : 'fragmentos'} ({sources.length - 1})</summary>
        <SourceList program={program} sources={sources.slice(1)} quoted={quoted} />
      </details>
    )}
  </>;
}

function SourceList({ program, sources, quoted = false }: { program: Program; sources: Sources; quoted?: boolean }) {
  return <ul className="sources">
    {sources.map(({ page, text, section }) => <li key={`${page}-${text}`}>
      <blockquote>{quoted ? `«${text}»` : text}</blockquote><ExcerptSource program={program} page={page} section={section} />
    </li>)}
  </ul>;
}
