import { FileText } from 'lucide-react';
import { pdfUrl, programYear } from './api';
import type { Comparison, Mode, Program } from './api';

type ProgramResult = Comparison['programs'][number];
type Source = ProgramResult['excerpts'][number];

export function ComparisonResults({ topic, mode, programs }: Comparison) {
  const withAnalysis = mode === 'analysis';
  return (
    <section className="mt-7" aria-labelledby="resultados-comparacion">
      <h3 className="results-title" id="resultados-comparacion" tabIndex={-1}>
        {withAnalysis ? `Propuestas sobre «${topic}»` : `Textos encontrados para «${topic}»`}
      </h3>
      <p className="muted mt-1 text-sm">
        {withAnalysis
          ? 'Las medidas se presentan con citas cotejadas con el texto del programa.'
          : 'Los pasajes se muestran tal como aparecen en los programas.'}
      </p>
      {programs.length > 1 && (
        <nav className="result-navigation" aria-label="Resultados por formación">
          {programs.map(({ program }) => (
            <a key={program.id} href={`#resultado-${program.id}`} aria-label={`Ir al resultado de ${program.party}`}>
              {program.abbreviation}
            </a>
          ))}
        </nav>
      )}
      <div className="mt-4 grid items-start gap-4 md:grid-cols-2">
        {programs.map((entry) => <ResultCard key={entry.program.id} entry={entry} mode={mode} />)}
      </div>
    </section>
  );
}

function ResultCard({ entry, mode }: { entry: ProgramResult; mode: Mode }) {
  const { program, excerpts, proposals, summary } = entry;
  return (
    <article id={`resultado-${program.id}`} className="result-card" tabIndex={-1} aria-labelledby={`result-name-${program.id}`}>
      <header className="flex items-center gap-3">
        <span className="party-mark">{program.abbreviation}</span>
        <div className="min-w-0 break-words">
          <h4 id={`result-name-${program.id}`} className="font-extrabold">{program.party}</h4>
          <p className="muted text-sm">{programYear(program)}</p>
        </div>
      </header>
      {mode === 'analysis' ? (
        proposals.length > 0 ? (
          <>
            {summary && (
              <div className="result-overview">
                <h5>En resumen</h5>
                <p className="muted">{summary}</p>
              </div>
            )}
            <div className="result-measures">
              <h5>Medidas concretas</h5>
              <ul>
                {proposals.map(({ page, evidence }) => (
                  <li key={`${page}-${evidence}`}>{evidence}</li>
                ))}
              </ul>
            </div>
            <details className="result-disclosure">
              <summary>Ver referencias ({proposals.length})</summary>
              <SourceList program={program} sources={proposals.map(({ page, evidence, section }) => ({ page, text: evidence, section }))} quoted />
            </details>
          </>
        ) : <EmptyResult program={program} analysis />
      ) : excerpts.length > 0 ? (
        <div className="mt-4">
          <h5 className="font-extrabold">{excerpts[0].related ? 'Textos de temas cercanos' : 'Textos del programa'}</h5>
          {excerpts[0].related && <p className="muted mt-1 text-sm">La búsqueda encontró pasajes de un tema relacionado.</p>}
          <SourceList program={program} sources={excerpts.slice(0, 1)} />
        </div>
      ) : <EmptyResult program={program} analysis={false} />}
      {excerpts.length > (mode === 'analysis' ? 0 : 1) && (
        <details className="result-disclosure">
          <summary>
            {mode === 'analysis' ? `Ver textos consultados (${excerpts.length})` : `Ver otros textos (${excerpts.length - 1})`}
          </summary>
          <SourceList program={program} sources={mode === 'analysis' ? excerpts : excerpts.slice(1)} />
        </details>
      )}
    </article>
  );
}

function EmptyResult({ program, analysis }: { program: Program; analysis: boolean }) {
  return (
    <div className="mt-4">
      <p className="font-bold">{analysis
        ? 'No se han encontrado propuestas relacionadas en los textos consultados.'
        : 'No se han encontrado textos para esta búsqueda.'}</p>
      <p className="muted mt-1 text-sm">El programa completo puede incluir otros pasajes sobre el tema.</p>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
        <a className="text-link" href="#topic">Buscar con otras palabras</a>
        <a className="text-link" href={pdfUrl(program.id)} target="_blank" rel="noreferrer"
          aria-label={`Abrir programa completo de ${program.party}`}>Abrir programa completo</a>
      </div>
    </div>
  );
}

function SourceList({ program, sources, quoted = false }: { program: Program; sources: Source[]; quoted?: boolean }) {
  return <ul className="sources">
    {sources.map(({ page, text, section }) => (
      <li key={`${page}-${text}`}>
        <blockquote>{quoted ? `«${text}»` : text}</blockquote>
        <div className="mt-2">
          {section && <p className="muted text-sm">Sección <span className="font-semibold">«{section}»</span></p>}
          <a className="text-link" href={pdfUrl(program.id, page)} target="_blank" rel="noreferrer"
            aria-label={`Consultar fuente · Pág. ${page} del PDF «${program.title}». ${programYear(program)}`}>
            <FileText size={16} aria-hidden="true" /> Consultar fuente · Pág. {page}
          </a>
        </div>
      </li>
    ))}
  </ul>;
}
