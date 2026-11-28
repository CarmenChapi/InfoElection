import { ArrowRight, BookOpen, Check, ChevronDown, Columns2, ExternalLink, FileStack, FileText, Info, Minus, Scale, Search, ShieldCheck, Vote } from 'lucide-react';
import { useEffect, useState } from 'react';
import { errorMessage, pdfUrl, programYear, request } from './api';
import type { Catalog, Program } from './api';
import { ComparisonPanel } from './ComparisonPanel';
import { cookiePolicyPath } from './cookieAnalytics';
import { PopularTopics } from './PopularTopics';
import { TopicCarousel } from './TopicCarousel';

const spanishCollation = new Intl.Collator('es', { sensitivity: 'base' });
// Totales estatales por candidatura publicados en el BOE. PSC-PSOE figura por separado.
const congress2023Votes = new Map([
  ['pp', 8_160_837],
  ['psoe', 6_600_383],
  ['vox', 3_057_000],
]);

export function App({ onOpenCookiePreferences }: { onOpenCookiePreferences?: () => void }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogError, setCatalogError] = useState('');
  const [retry, setRetry] = useState(0);
  const [order, setOrder] = useState<'congress-2023' | 'alphabetical'>('congress-2023');
  const [selected, setSelected] = useState<string[]>([]);
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [completedQueries, setCompletedQueries] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    request<Catalog>('/programs', { signal: controller.signal })
      .then((loadedCatalog) => {
        if (controller.signal.aborted) return;
        setCatalog(loadedCatalog);
        setSelected(loadedCatalog.programs.slice(0, 4).map(({ id }) => id));
      })
      .catch((error) => { if (!controller.signal.aborted) setCatalogError(errorMessage(error)); });
    return () => controller.abort();
  }, [retry]);

  const programs = [...(catalog?.programs ?? [])].sort((a, b) => {
    if (order === 'congress-2023') {
      const votesA = congress2023Votes.get(a.id);
      const votesB = congress2023Votes.get(b.id);
      if (votesA !== votesB) {
        if (votesA === undefined) return 1;
        if (votesB === undefined) return -1;
        return votesB - votesA;
      }
    }
    return spanishCollation.compare(a.party, b.party) ||
      spanishCollation.compare(a.title, b.title) ||
      spanishCollation.compare(a.id, b.id);
  });
  const allSelected = programs.length > 0 && selected.length === programs.length;
  const compareLabel = <>Comparar propuestas ({selected.length}) <ArrowRight size={16} aria-hidden="true" /></>;

  function toggle(id: string) {
    setSelected((current) => current.includes(id)
      ? current.filter((selection) => selection !== id)
      : current.length < 4 ? [...current, id] : current);
  }

  return (
    <>
      <a href="#contenido" className="skip-link">Saltar al contenido</a>
      <header className="site-header" id="inicio">
        <div className="shell header-layout">
          <Brand />
          <nav aria-label="Navegación principal" className="primary-nav">
            <a href="#programas">Programas</a><a href="#comparar">Comparar</a><a href="#metodologia">Metodología</a>
          </nav>
        </div>
      </header>

      <main id="contenido" className="shell main-layout">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow">Elecciones generales <span aria-hidden="true">·</span> <time className="whitespace-nowrap" dateTime="2026-11-29">29N de 2026</time></p>
            <h1 id="hero-title">Las propuestas,<br /> <span>en claro.</span></h1>
            <p className="hero-description">Descubre qué propone cada partido sobre los temas que te interesan y consulta las fuentes originales.</p>
            <div className="hero-actions">
              <a className="button button-primary" href="#comparar"><Columns2 size={18} aria-hidden="true" /> Comparar propuestas</a>
              <a className="button button-outline" href="#programas"><BookOpen size={19} aria-hidden="true" /> Explorar programas</a>
            </div>
          </div>
          <img className="hero-image" src="/urna-electoral-vibrante.webp" alt="" width="1100" height="733" fetchPriority="high" />
        </section>

        <ul className="hero-facts" role="list" aria-label="Sobre InfoElection">
          <li>
            <FileStack size={20} aria-hidden="true" />
            <div>
              <strong>{catalog ? `${programs.length} ${programs.length === 1 ? 'programa' : 'programas'}` : 'Programas electorales'}</strong>
              <p className="muted">Documentos originales</p>
            </div>
          </li>
          <li>
            <ShieldCheck size={20} aria-hidden="true" />
            <div>
              <strong>Citas cotejadas con el PDF</strong>
              <p className="muted">Enlaces a la página original</p>
            </div>
          </li>
          <li>
            <Scale size={20} aria-hidden="true" />
            <div>
              <strong>Mismo criterio</strong>
              <p className="muted">Para todos los partidos</p>
            </div>
          </li>
        </ul>

        <TopicCarousel onSelect={setTopic} busy={busy} />

        <section id="programas" aria-labelledby="program-title" className="catalog-section">
          <h2 className="section-title" id="program-title">Programas electorales</h2>
          <p className="muted mt-2">Selecciona los partidos cuyas propuestas quieres comparar o consulta sus programas originales.</p>
          {catalogError && <div role="alert" className="notice notice-error mt-5">
            {catalogError} <button type="button" className="text-link" onClick={() => { setCatalogError(''); setRetry(retry + 1); }}>Reintentar</button>
          </div>}
          {!catalog && !catalogError && <p className="muted mt-5" role="status">Cargando programas…</p>}
          {catalog && !programs.length && <p className="muted mt-5">El catálogo aún no está disponible.</p>}
          {programs.length > 0 && (
            <>
              <div className="catalog-tools">
                {programs.length <= 4 && (
                  <CatalogCheckbox label="Seleccionar todos" checked={allSelected} mixed={selected.length > 0 && !allSelected}
                    disabled={busy} onChange={(checked) => setSelected(checked ? programs.map(({ id }) => id) : [])} />
                )}
                <div className="catalog-sort">
                  <label htmlFor="catalog-order" className="catalog-order-label max-[30rem]:sr-only">Ordenar por</label>
                  <div className="relative min-w-0">
                    <select id="catalog-order" className="catalog-order" value={order}
                      onChange={(event) => setOrder(event.currentTarget.value === 'alphabetical' ? 'alphabetical' : 'congress-2023')}>
                      <option value="congress-2023">Votos al Congreso (2023)</option>
                      <option value="alphabetical">Nombre de la formación (A–Z)</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute inset-y-0 right-2 my-auto" size={15} aria-hidden="true" />
                  </div>
                  <details className="catalog-order-info">
                    <summary aria-label="Cómo se ordenan los programas"><Info size={17} aria-hidden="true" /></summary>
                    <p className="catalog-order-note muted">
                      {order === 'congress-2023'
                        ? 'El orden inicial sigue el total estatal de votos al Congreso del 23 de julio de 2023, de mayor a menor. Las formaciones sin resultado asociado en 2023, incluidas las de nueva creación, aparecen después por orden alfabético.'
                        : 'Los programas se ordenan por el nombre completo de la formación. Si una formación tiene varios programas, se ordenan por título.'}
                    </p>
                  </details>
                </div>
              </div>
              <div className="catalog-grid">
                {programs.map((program) => <ProgramCard program={program} key={program.id}
                  checked={selected.includes(program.id)} disabled={busy || (selected.length >= 4 && !selected.includes(program.id))}
                  onToggle={() => toggle(program.id)} />)}
              </div>
              <footer className="catalog-footer">
                <p className="muted text-sm" role="status">{selected.length} de {programs.length} partidos seleccionados</p>
                {selected.length > 0
                  ? <a href="#comparar" className="button button-secondary">{compareLabel}</a>
                  : <button type="button" className="button button-secondary" disabled>{compareLabel}</button>}
              </footer>
            </>
          )}
        </section>

        <ComparisonPanel programs={programs} selected={selected} toggle={toggle} topic={topic} setTopic={setTopic} busy={busy} setBusy={setBusy}
          completedQueries={completedQueries} onQueryComplete={() => setCompletedQueries((count) => count + 1)}
          catalogLoading={!catalog && !catalogError} analysisAvailable={catalog?.analysisAvailable ?? false} />

        <PopularTopics completedQueries={completedQueries} busy={busy} onSelect={setTopic} />

        <section id="metodologia" className="method-section" aria-labelledby="method-title">
          <h2 className="section-title" id="method-title">¿Cómo funciona InfoElection?</h2>
          <p className="muted mt-2">Descubre de dónde procede la información y cómo se elaboran las comparaciones.</p>
          <div className="mt-5 grid gap-5 min-[36rem]:grid-cols-3">
            <MethodItem icon={FileStack} title="Documentos originales">
              Utilizamos los programas del 29N de 2026 de cuatro formaciones. Puedes consultar y descargar cada PDF desde el catálogo.
            </MethodItem>
            <MethodItem icon={Search} title="Búsqueda inteligente">
              La búsqueda usa palabras clave, sinónimos y temas relacionados para encontrar fragmentos en los programas.
            </MethodItem>
            <MethodItem icon={ShieldCheck} title="Información verificable">
              La IA resume las medidas encontradas y compara las propuestas. Cada afirmación enlaza a sus páginas de referencia y puedes abrir las citas cotejadas con el programa.
            </MethodItem>
          </div>
          <div className="method-notes">
            <div>
              <h3><Scale size={18} aria-hidden="true" /> Independencia y transparencia</h3>
              <p className="muted mt-2">InfoElection es un proyecto independiente de las instituciones públicas con una finalidad exclusivamente informativa. Aplica los mismos criterios de búsqueda y selección a todas las formaciones.</p>
              <p className="muted mt-2">Las comparaciones facilitan el acceso a los programas para que cada persona pueda formarse su propia opinión y decidir su voto.</p>
            </div>
            <div>
              <h3><Info size={18} aria-hidden="true" /> Limitaciones</h3>
              <p className="muted mt-2">
                Una propuesta que figure en el programa puede quedar fuera de los resultados. Consulta los{' '}
                <a href="#programas" className="font-semibold text-[var(--secondary)] underline-offset-4 hover:underline">PDF completos</a>{' '}
                para ampliar la búsqueda.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="shell flex flex-wrap items-center justify-between gap-5">
          <div className="grid gap-2">
            <Brand />
            <small className="muted text-xs">© 2026 InfoElection · Proyecto independiente</small>
          </div>
          <nav className="site-footer-links" aria-label="Información del sitio">
            <a className="text-link" href={cookiePolicyPath}>Política de cookies</a>
            {onOpenCookiePreferences && (
              <button type="button" className="text-link" onClick={onOpenCookiePreferences}>Preferencias de cookies</button>
            )}
            <a className="text-link" href="#inicio">Volver al inicio</a>
          </nav>
        </div>
      </footer>
    </>
  );
}

function Brand() {
  return <a href="#inicio" className="brand" aria-label="InfoElection, inicio">
    <span className="brand-mark"><Vote size={23} strokeWidth={2} aria-hidden="true" /></span>
    <span>Info<span className="brand-accent">Election</span></span>
  </a>;
}

function CatalogCheckbox({ label, checked, disabled, mixed = false, iconOnly = false, onChange }: {
  label: string; checked: boolean; disabled: boolean; mixed?: boolean; iconOnly?: boolean; onChange: (checked: boolean) => void;
}) {
  const Icon = mixed ? Minus : Check;
  return <label className="catalog-checkbox" data-icon-only={iconOnly}>
    <input type="checkbox" className="sr-only" checked={checked} disabled={disabled}
      ref={(input) => { if (input) input.indeterminate = mixed; }}
      onChange={(event) => onChange(event.currentTarget.checked)} />
    <span className="catalog-check" aria-hidden="true"><Icon size={13} strokeWidth={3} /></span>
    <span className={iconOnly ? 'sr-only' : undefined}>{label}</span>
  </label>;
}

function ProgramCard({ program, checked, disabled, onToggle }: {
  program: Program; checked: boolean; disabled: boolean; onToggle: () => void;
}) {
  return <article className="program-card" data-selected={checked}>
    <div className="flex items-center justify-between gap-3">
      <span className="party-mark">{program.abbreviation}</span>
      <CatalogCheckbox label={`Comparar ${program.party}`} checked={checked} disabled={disabled} onChange={onToggle} iconOnly />
    </div>
    <h3>{program.party}</h3>
    <p className="program-meta">{programYear(program)} · {program.pageCount} {program.pageCount === 1 ? 'página' : 'páginas'}</p>
    <div className="card-footer">
      <a href={pdfUrl(program.id)} target="_blank" rel="noreferrer" className="text-link"
        aria-label={`Ver programa PDF de ${program.party}`}>
        <FileText size={15} aria-hidden="true" /> Ver programa PDF <ExternalLink size={13} aria-hidden="true" />
      </a>
    </div>
  </article>;
}

function MethodItem({ icon: Icon, title, children }: {
  icon: typeof FileText; title: string; children: string;
}) {
  return <article className="method-item">
    <Icon size={20} aria-hidden="true" />
    <h3>{title}</h3>
    <p className="muted">{children}</p>
  </article>;
}
