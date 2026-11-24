import { BookOpen, CheckCircle2, ChevronDown, Columns2, FileText, ListChecks, Search, ShieldCheck, Upload, Vote } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { errorMessage, pdfUrl, programYear, request } from './api';
import type { Catalog, Program } from './api';
import { ComparisonPanel } from './ComparisonPanel';
import { UploadDialog } from './UploadDialog';

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');
const spanishCollation = new Intl.Collator('es', { sensitivity: 'base' });
const congress2023Source = 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2023-18907';
// Totales estatales por candidatura publicados en el BOE. PSC-PSOE figura por separado.
const congress2023Votes = new Map([
  ['pp', 8_160_837],
  ['psoe', 6_600_383],
  ['vox', 3_057_000],
]);

export function App() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogError, setCatalogError] = useState('');
  const [retry, setRetry] = useState(0);
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<'congress-2023' | 'alphabetical'>('congress-2023');
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    request<Catalog>('/programs', { signal: controller.signal })
      .then(setCatalog)
      .catch((error) => { if (!controller.signal.aborted) setCatalogError(errorMessage(error)); });
    return () => controller.abort();
  }, [retry]);

  const programs = [...(catalog?.programs ?? [])].sort((a, b) => {
    const voteDifference = order === 'congress-2023'
      ? (congress2023Votes.get(b.id) ?? -1) - (congress2023Votes.get(a.id) ?? -1)
      : 0;
    return voteDifference ||
      spanishCollation.compare(a.party, b.party) ||
      spanishCollation.compare(a.title, b.title) ||
      spanishCollation.compare(a.id, b.id);
  });
  const query = fold(search.trim());
  const matches = programs.filter(({ party, abbreviation, title }) => fold(`${party} ${abbreviation} ${title}`).includes(query));

  function toggle(id: string) {
    setSelected((current) => current.includes(id)
      ? current.filter((selection) => selection !== id)
      : current.length < 4 ? [...current, id] : current);
  }

  function added(program: Program) {
    setCatalog((current) => current && {
      ...current,
      programs: [...current.programs, program],
    });
    setSearch('');
    setAnnouncement(`Se añadió «${program.title}» al catálogo.`);
    window.location.hash = 'programas';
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
          {catalog?.uploadsEnabled && <button className="button button-secondary header-upload" type="button"
            onClick={() => dialog.current?.showModal()}><Upload size={18} aria-hidden="true" /> Subir programa</button>}
        </div>
      </header>

      <main id="contenido" className="shell main-layout">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow">España <span aria-hidden="true">·</span> Archivo electoral</p>
            <h1 id="hero-title">Las propuestas,<br /> <span>en claro.</span></h1>
            <p className="hero-description">Explora los programas electorales y contrasta sus propuestas con referencias al documento original.</p>
            <div className="hero-actions">
              <a className="button button-primary" href="#programas"><BookOpen size={19} aria-hidden="true" /> Explorar programas</a>
              <a className="button button-secondary" href="#comparar"><Columns2 size={18} aria-hidden="true" /> Comparar propuestas</a>
            </div>
          </div>
          <img className="hero-image" src="/urna-electoral-vibrante.webp" alt="" width="1100" height="733" fetchPriority="high" />
        </section>

        <section id="programas" aria-labelledby="program-title" className="catalog-section">
          <div className="catalog-heading">
            <div>
              <h2 className="section-title" id="program-title">Programas electorales</h2>
              <p className="muted mt-1">Documentos de la colección inicial y del catálogo compartido.</p>
            </div>
            <div className="catalog-controls">
              <label className="search-field">
                <Search size={19} aria-hidden="true" />
                <input type="search" placeholder="Buscar un partido o programa" aria-label="Buscar un partido o programa"
                  value={search} onChange={(event) => setSearch(event.currentTarget.value)} />
              </label>
              <label className="field-label grid gap-1">
                Ordenar por
                <span className="relative">
                  <select className="input catalog-order" value={order}
                    onChange={(event) => setOrder(event.currentTarget.value === 'alphabetical' ? 'alphabetical' : 'congress-2023')}>
                    <option value="congress-2023">Votos al Congreso (2023)</option>
                    <option value="alphabetical">Nombre de la formación (A–Z)</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute inset-y-0 right-3 my-auto" size={17} aria-hidden="true" />
                </span>
              </label>
            </div>
          </div>
          {announcement && <p role="status" className="notice notice-success mt-5"><CheckCircle2 size={18} />{announcement}</p>}
          {catalogError && <div role="alert" className="notice notice-error mt-5">
            {catalogError} <button type="button" className="text-link" onClick={() => { setCatalogError(''); setRetry(retry + 1); }}>Reintentar</button>
          </div>}
          {!catalog && !catalogError && <p className="muted mt-5" role="status">Cargando programas…</p>}
          {catalog && (
            <>
              <p className="catalog-count" aria-live="polite">{matches.length} {matches.length === 1 ? 'programa' : 'programas'}</p>
              {matches.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {matches.map((program) => <ProgramCard program={program} key={program.id}
                  checked={selected.includes(program.id)} disabled={busy || (selected.length >= 4 && !selected.includes(program.id))}
                  onToggle={() => toggle(program.id)} />)}
              </div> : <p className="empty-state">No hay programas que coincidan con la búsqueda.</p>}
              <footer className="muted mt-4 border-t border-[var(--line)] pt-3 text-sm" aria-live="polite">
                {order === 'congress-2023' ? (
                  <p>
                    El orden inicial sigue el <strong className="text-[var(--surface-light)]">total estatal de votos al Congreso del 23 de julio de 2023</strong>, de mayor a menor. Los programas sin un resultado asociado aparecen después, en orden alfabético.{' '}
                    <a className="text-link" href={congress2023Source} target="_blank" rel="noreferrer">Resultados oficiales en el BOE</a>
                  </p>
                ) : (
                  <p>Los programas se muestran en <strong className="text-[var(--surface-light)]">orden alfabético por el nombre completo de la formación</strong>. Si una formación tiene varios programas, se ordenan por título.</p>
                )}
              </footer>
              {selected.length > 0 && <div className="flex justify-end mt-4">
                <a href="#comparar" className="button button-secondary"><Columns2 size={18} aria-hidden="true" />
                  Consultar selección ({selected.length})
                </a>
              </div>}
            </>
          )}
        </section>

        <ComparisonPanel programs={programs} selected={selected} toggle={toggle} busy={busy} setBusy={setBusy}
          analysisAvailable={catalog?.analysisAvailable ?? false} />

        <section id="metodologia" className="method-section" aria-labelledby="method-title">
          <h2 className="section-title" id="method-title">Metodología</h2>
          <div className="grid gap-6 mt-6 md:grid-cols-3">
            <MethodItem icon={FileText} title="Documentos de origen">La colección inicial procede de los PDF aportados al proyecto. Cada ficha indica el año de su edición y enlaza al archivo original.</MethodItem>
            <MethodItem icon={ListChecks} title="Búsqueda por tema">La búsqueda ordena los fragmentos por coincidencias con el tema y muestra la página del PDF.</MethodItem>
            <MethodItem icon={ShieldCheck} title="Propuestas con referencias">La IA selecciona hasta tres citas de medidas explícitas por programa. Cada cita se comprueba con el texto extraído y enlaza a la página del PDF original.</MethodItem>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="shell flex flex-wrap justify-between items-center gap-5"><Brand /><a className="text-link" href="#inicio">Volver al inicio</a></div>
      </footer>
      {catalog?.uploadsEnabled && <UploadDialog dialog={dialog} onAdded={added} />}
    </>
  );
}

function Brand() {
  return <a href="#inicio" className="brand" aria-label="InfoElection, inicio">
    <span className="brand-mark"><Vote size={23} strokeWidth={2} aria-hidden="true" /></span>
    <span>Info<span className="brand-accent">Election</span></span>
  </a>;
}

function ProgramCard({ program, checked, disabled, onToggle }: {
  program: Program; checked: boolean; disabled: boolean; onToggle: () => void;
}) {
  return <article className="program-card" data-selected={checked}>
    <div className="flex items-center justify-between gap-3">
      <span className="party-mark">{program.abbreviation}</span>
      <span className="file-meta"><FileText size={15} aria-hidden="true" /> {program.pageCount} págs.</span>
    </div>
    <h3>{program.party}</h3>
    <p className="program-title">{program.title}<span className="mt-1 block text-sm">{programYear(program)}</span></p>
    <div className="card-footer">
      <a href={pdfUrl(program.id)} target="_blank" rel="noreferrer" className="text-link"
        aria-label={`Ver PDF de ${program.party}`}>Ver PDF</a>
      <label className="card-choice">
        <input type="checkbox" checked={checked} disabled={disabled} onChange={onToggle}
          aria-label={`Comparar ${program.party}`} />
        Comparar
      </label>
    </div>
  </article>;
}

function MethodItem({ icon: Icon, title, children }: {
  icon: typeof FileText; title: string; children: string;
}) {
  return <article className="method-item">
    <Icon size={22} aria-hidden="true" />
    <h3>{title}</h3>
    <p className="muted">{children}</p>
  </article>;
}
