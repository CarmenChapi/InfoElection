import { Columns2, FileText, LoaderCircle, Search, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { errorMessage, pdfUrl, request } from './api';
import type { Comparison, Mode, Program } from './api';

const topics = ['Vivienda', 'Sanidad', 'Educación', 'Empleo', 'Medio ambiente', 'Pensiones'];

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
  const ready = selected.length > 0 && topic.trim().length >= 2;

  useEffect(() => { setError(''); setResult(null); }, [selected, topic]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const mode: Mode = submitter?.getAttribute('value') === 'analysis' ? 'analysis' : 'excerpts';
    if (!ready || busy || (mode === 'analysis' && !analysisAvailable)) return;

    setBusy(true);
    setCurrentMode(mode);
    setError('');
    setResult(null);
    try {
      setResult(await request<Comparison>('/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ programIds: selected, topic, mode }),
      }));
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
          <p className="muted mt-1">Elige hasta cuatro programas y consulta qué plantean sobre un tema.</p>
        </div>
      </div>
      <form onSubmit={submit} className="comparison-form mt-6">
        <fieldset className="grid gap-5" disabled={busy}>
          <div>
            <div className="field-label" id="parties-label">Programas <span className="field-count">{selected.length} de 4</span></div>
            <div role="group" aria-labelledby="parties-label" className="flex flex-wrap gap-2 mt-3">
              {programs.map((program) => (
                <label className="choice" key={program.id} title={program.party}>
                  <input type="checkbox" checked={selected.includes(program.id)}
                    disabled={selected.length >= 4 && !selected.includes(program.id)} onChange={() => toggle(program.id)} />
                  {program.abbreviation}
                </label>
              ))}
              {!programs.length && <p className="muted">El catálogo aún no está disponible.</p>}
            </div>
          </div>
          <div>
            <label htmlFor="topic" className="field-label">Tema de consulta</label>
            <input id="topic" className="input mt-2" placeholder="Por ejemplo, alquiler de vivienda" value={topic}
              onChange={(event) => setTopic(event.currentTarget.value)} required minLength={2} maxLength={80} />
            <div className="flex flex-wrap gap-2 mt-3" aria-label="Temas sugeridos">
              {topics.map((name) => <button type="button" className="topic-chip" aria-pressed={topic === name}
                onClick={() => setTopic(name)} key={name}>{name}</button>)}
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
        {!analysisAvailable && <p id="analysis-status" className="muted text-sm mt-3">El análisis con IA requiere configurar OpenAI en el servidor.</p>}
        {error && <p role="alert" className="notice notice-error mt-4">{error}</p>}
      </form>
      <div aria-live="polite" aria-busy={busy}>
        {result && (
          <div className="mt-7">
            <h3 className="results-title">{result.mode === 'analysis' ? 'Análisis' : 'Fragmentos'} sobre «{result.topic}»</h3>
            <div className="grid gap-4 mt-4 md:grid-cols-2">
              {result.programs.map(({ program, excerpts, proposals }) => (
                <article key={program.id} className="result-card">
                  <div className="flex items-center gap-3">
                    <span className={`party-mark ${program.color}`}>{program.abbreviation}</span>
                    <h4 className="font-extrabold">{program.party}</h4>
                  </div>
                  {result.mode === 'analysis' && (
                    proposals.length > 0
                      ? <ul className="sources">{proposals.map(({ text, page, evidence }, index) => (
                        <li key={`${page}-${index}`}>
                          <p className="font-semibold">{text}</p>
                          <blockquote>«{evidence}»</blockquote>
                          <SourceLink id={program.id} page={page} />
                        </li>
                      ))}</ul>
                      : <p className="muted mt-4">No se encontraron propuestas con una cita verificable en los fragmentos recuperados.</p>
                  )}
                  {excerpts.length ? (
                    result.mode === 'analysis'
                      ? <details className="mt-4"><summary>Fragmentos consultados</summary><Excerpts id={program.id} excerpts={excerpts} /></details>
                      : <Excerpts id={program.id} excerpts={excerpts} />
                  ) : <p className="muted mt-4">Sin fragmentos coincidentes. Prueba con otros términos.</p>}
                </article>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function SourceLink({ id, page }: { id: string; page: number }) {
  return <a className="text-link mt-2" href={pdfUrl(id, page)} target="_blank" rel="noreferrer">
    <FileText size={16} aria-hidden="true" /> Página {page} del PDF
  </a>;
}

function Excerpts({ id, excerpts }: { id: string; excerpts: Comparison['programs'][number]['excerpts'] }) {
  return <ul className="sources">
    {excerpts.map(({ page, text }) => <li key={page}>
      <blockquote>{text}</blockquote><SourceLink id={id} page={page} />
    </li>)}
  </ul>;
}
