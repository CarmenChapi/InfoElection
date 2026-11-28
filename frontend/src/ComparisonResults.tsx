import { FileText } from 'lucide-react';
import { pdfUrl, programYear } from './api';
import type { AnalysisClaim, Comparison, Mode, Program } from './api';

type ProgramResult = Comparison['programs'][number];
type Source = ProgramResult['excerpts'][number];

export function ComparisonResults({ topic, mode, programs, analysis }: Comparison) {
  const withAnalysis = mode === 'analysis';
  return (
    <section className="mt-7" aria-labelledby="resultados-comparacion">
      <h3 className="results-title" id="resultados-comparacion" tabIndex={-1}>
        {withAnalysis ? `Análisis con IA sobre «${topic}»` : `Textos encontrados para «${topic}»`}
      </h3>
      <p className="muted mt-1 text-sm">
        {withAnalysis
          ? 'Cada afirmación enlaza a las páginas que la respaldan.'
          : 'Los pasajes se muestran tal como aparecen en los programas.'}
      </p>
      {withAnalysis && analysis && <AnalysisOverview analysis={analysis} programs={programs} />}
      {programs.length > 1 && (
        <nav className="result-navigation" aria-label="Resultados por formación">
          {programs.map(({ program }) => (
            <a key={program.id} href={`#resultado-${program.id}`}
              aria-label={`${program.abbreviation} · Ir al resultado de ${program.party}`}>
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

function AnalysisOverview({ analysis, programs }: { analysis: NonNullable<Comparison['analysis']>; programs: ProgramResult[] }) {
  const programsById = new Map(programs.map(({ program }) => [program.id, program]));
  const supportedPrograms = programs.filter(({ proposals }) => proposals.length > 0).length;

  return (
    <div className="analysis-overview">
      <AnalysisSection title="Resumen general" claims={analysis.summary} programs={programsById}
        empty={supportedPrograms
          ? 'Las medidas respaldadas se muestran por formación. La evidencia verificada no permite elaborar un resumen general.'
          : 'La información encontrada en los textos consultados es insuficiente para resumir este tema.'} />
      {programs.length > 1 && (
        supportedPrograms < 2 ? (
          <p className="muted text-sm">Hace falta información suficiente en al menos dos programas para comparar sus similitudes y diferencias.</p>
        ) : (
          <div className="analysis-comparison">
            <AnalysisSection title="Similitudes" claims={analysis.similarities} programs={programsById}
              empty="No se identificaron similitudes respaldadas en los textos consultados." />
            <AnalysisSection title="Diferencias" claims={analysis.differences} programs={programsById}
              empty="No se identificaron diferencias respaldadas en los textos consultados." />
          </div>
        )
      )}
    </div>
  );
}

function AnalysisSection({ title, claims, programs, empty }: {
  title: string;
  claims: AnalysisClaim[];
  programs: Map<string, Program>;
  empty: string;
}) {
  return (
    <section className="analysis-section">
      <h4>{title}</h4>
      {claims.length ? (
        <ul className="analysis-claims">
          {claims.map(({ text, references }, index) => (
            <li key={index}>
              <p>{text}</p>
              <div className="claim-references">
                {references.map(({ programId, page }) => {
                  const program = programs.get(programId);
                  return program && <PageReference key={`${programId}-${page}`} program={program} page={page} showParty />;
                })}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="muted mt-1 text-sm">{empty}</p>}
    </section>
  );
}

function ResultCard({ entry, mode }: { entry: ProgramResult; mode: Mode }) {
  const { program, excerpts, proposals } = entry;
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
          <div className="result-measures">
            <h5>Principales propuestas</h5>
            <ul>
              {proposals.map(({ page, text, evidence }) => (
                <li key={`${page}-${evidence}`}>
                  <p>{text}</p>
                  <div className="claim-references"><PageReference program={program} page={page} /></div>
                </li>
              ))}
            </ul>
          </div>
        ) : <EmptyResult program={program} analysis />
      ) : excerpts.length > 0 ? (
        <div className="mt-4">
          <h5 className="font-extrabold">{excerpts[0].related ? 'Textos de temas cercanos' : 'Textos del programa'}</h5>
          {excerpts[0].related && <p className="muted mt-1 text-sm">La búsqueda encontró pasajes de un tema relacionado.</p>}
          <SourceList program={program} sources={excerpts.slice(0, 1)} />
        </div>
      ) : <EmptyResult program={program} analysis={false} />}
      {mode === 'analysis' && (proposals.length > 0 || excerpts.length > 0) && (
        <details className="result-disclosure">
          <summary>Ver evidencia documental</summary>
          {proposals.length > 0 && (
            <div className="evidence-group">
              <h5>Citas verificadas ({proposals.length})</h5>
              <SourceList program={program} sources={proposals.map(({ page, evidence, section }) => ({ page, text: evidence, section }))} quoted />
            </div>
          )}
          {excerpts.length > 0 && (
            <div className="evidence-group">
              <h5>Textos consultados ({excerpts.length})</h5>
              <SourceList program={program} sources={excerpts} />
            </div>
          )}
        </details>
      )}
      {mode === 'excerpts' && excerpts.length > 1 && (
        <details className="result-disclosure">
          <summary>Ver otros textos ({excerpts.length - 1})</summary>
          <SourceList program={program} sources={excerpts.slice(1)} />
        </details>
      )}
    </article>
  );
}

function EmptyResult({ program, analysis }: { program: Program; analysis: boolean }) {
  return (
    <div className="mt-4">
      <p className="font-bold">{analysis
        ? 'La información encontrada es insuficiente para identificar una propuesta sobre este tema.'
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

function PageReference({ program, page, showParty = false }: { program: Program; page: number; showParty?: boolean }) {
  const label = `${showParty ? `${program.abbreviation} · ` : ''}Pág. ${page}`;
  return (
    <a className="claim-reference" href={pdfUrl(program.id, page)} target="_blank" rel="noreferrer"
      aria-label={`${label} del programa de ${program.party}. ${programYear(program)}`}>
      {label}
    </a>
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
