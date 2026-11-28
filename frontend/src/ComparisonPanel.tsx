import { ChevronDown, Columns2, FileText, Search, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { errorMessage, programYear, request } from './api';
import type { Comparison, Mode, Program } from './api';
import { ComparisonResults } from './ComparisonResults';
import { suggestedTopics } from './topics';

export function ComparisonPanel({ programs, selected, toggle, topic, setTopic, busy, setBusy, catalogLoading, analysisAvailable,
  completedQueries, onQueryComplete }: {
  programs: Program[];
  selected: string[];
  toggle: (id: string) => void;
  topic: string;
  setTopic: (topic: string) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  catalogLoading: boolean;
  analysisAvailable: boolean;
  completedQueries: number;
  onQueryComplete: () => void;
}) {
  const [result, setResult] = useState<Comparison | null>(null);
  const [error, setError] = useState('');
  const [currentMode, setCurrentMode] = useState<Mode>('excerpts');
  const topicLength = topic.trim().length;
  const ready = selected.length > 0 && topicLength >= 2 && topicLength <= 80;
  const normalizedTopic = topic.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('es').normalize('NFC');
  const resultsById = new Map(result?.programs.map((entry) => [entry.program.id, entry]));
  const orderedResults = programs.map(({ id }) => resultsById.get(id)).filter((entry) => entry !== undefined);
  const previousResult = result !== null && (
    busy || Boolean(error) || result.topic !== topic.trim() ||
    result.programs.length !== selected.length ||
    result.programs.some(({ program }) => !selected.includes(program.id))
  );
  const catalogStatus = catalogLoading ? 'Cargando programas…'
    : programs.length > 0 && !analysisAvailable ? 'El análisis con IA no está disponible. Puedes usar la búsqueda semántica.' : '';
  let queryStatus = '';
  if (previousResult) {
    queryStatus = 'Se muestran los resultados de la consulta anterior.';
  } else if (result) {
    const count = orderedResults.length;
    queryStatus = `Consulta completada. ${count} ${count === 1 ? 'programa consultado' : 'programas consultados'}.`;
  }

  useEffect(() => { setError(''); }, [selected, topic]);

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
      onQueryComplete();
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
                  <Sparkles size={18} aria-hidden="true" />
                  {busy && currentMode === 'analysis' ? 'Comparando…' : 'Comparar con IA'}
                </button>
                <button className="button button-outline" type="submit" disabled={!ready} aria-disabled={busy || undefined}
                  aria-describedby="comparison-modes">
                  <Search size={18} aria-hidden="true" />
                  {busy && currentMode === 'excerpts' ? 'Buscando…' : 'Búsqueda semántica'}
                </button>
              </div>
            </div>
            <div className="comparison-feedback" role="status">
              {busy ? (
                <div className="comparison-loading">
                  <p className="font-bold">
                    {currentMode === 'analysis' ? 'Analizando las propuestas con IA…' : 'Buscando fragmentos en los programas…'}
                  </p>
                  {queryStatus && <p className="muted">{queryStatus}</p>}
                  <div className="comparison-loading-track" aria-hidden="true" />
                </div>
              ) : <p className="muted">{queryStatus}</p>}
            </div>
            <p id="comparison-modes" className="muted mt-2 text-sm">
              <strong>Comparar con IA</strong> resume y contrasta las propuestas. <strong>Búsqueda semántica</strong> muestra los textos originales y sus páginas.
            </p>
            {catalogStatus && <p id="analysis-status" className="muted mt-2 text-sm" role="status">{catalogStatus}</p>}
            <div className="mt-3">
              <p id="suggested-topics-label" className="field-label">Temas sugeridos</p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-labelledby="suggested-topics-label">
                {suggestedTopics.map(({ name, icon: Icon }) => (
                  <button type="button" className="topic-chip" aria-pressed={normalizedTopic === name.toLocaleLowerCase('es')} disabled={busy}
                    onClick={() => setTopic(name)} key={name}><Icon size={15} aria-hidden="true" />{name}</button>
                ))}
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
      {result && <a className="text-link comparison-results-link" href="#resultados-comparacion">Ir a resultados</a>}
      {result && (
        <ComparisonResults key={completedQueries} {...result} programs={orderedResults} />
      )}
    </section>
  );
}
