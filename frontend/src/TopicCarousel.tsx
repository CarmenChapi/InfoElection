import { ArrowRight, ChevronLeft, ChevronRight, CircleCheck, Pause, Play, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { pdfUrl } from './api';
import { carouselParties, comparisonExamples, individualExamples } from './carouselExamples';
import type { CarouselSource } from './carouselExamples';
import { FloatingTopics } from './FloatingTopics';
import { carouselTopicNames } from './topics';

const slides = [
  { type: 'overview', title: `Cuatro programas. ${carouselTopicNames.length} temas para comparar.` },
  ...comparisonExamples.map((example) => ({ type: 'comparison' as const, ...example })),
  { type: 'examples', title: 'Cada partido, sus propuestas' },
  { type: 'start', title: 'Tú eliges qué quieres saber.' },
] as const;

const timePerProposal = 1200;
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

export function TopicCarousel({ onSelect, busy }: { onSelect: (topic: string) => void; busy: boolean }) {
  const [position, setPosition] = useState(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const slide = slides[position];

  function move(direction: -1 | 1) {
    setPosition((current) => Math.max(0, Math.min(slides.length - 1, current + direction)));
  }

  return (
    <section className="topic-carousel" aria-labelledby="topic-carousel-title">
      <header className="topic-carousel-heading">
        <h2 id="topic-carousel-title">Temas para comparar</h2>
        <p role="status" className="muted">{position + 1} de {slides.length}</p>
      </header>
      <div className="topic-carousel-progress" aria-hidden="true">
        {slides.map(({ title }, index) => <span key={title} data-reached={index <= position} />)}
      </div>

      <div className="topic-carousel-slide" id="topic-carousel-slide" role="group" aria-labelledby="topic-slide-title"
        onTouchStart={(event) => {
          const touch = event.touches[0];
          touchStart.current = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchCancel={() => { touchStart.current = null; }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          touchStart.current = null;
          const end = event.changedTouches[0];
          if (!start || !end) return;
          const deltaX = end.clientX - start.x;
          const deltaY = end.clientY - start.y;
          if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY)) move(deltaX < 0 ? 1 : -1);
        }}>
        <div key={position} className={`topic-slide-content topic-slide-${slide.type}`}>
          {slide.type === 'overview' && (
            <ul className="topic-slide-parties topic-slide-corners" aria-label="Formaciones incluidas">
              {Object.entries(carouselParties).map(([id, name]) => <li className="party-mark" key={id}>{name}</li>)}
            </ul>
          )}
          {slide.type === 'start' && <Search className="topic-slide-start-icon" size={28} aria-hidden="true" />}
          <h3 id="topic-slide-title">{slide.title}</h3>

          {slide.type === 'overview' && (
            <>
              <p className="muted">Elige un tema para consultar las propuestas y sus fuentes.</p>
              <FloatingTopics onSelect={onSelect} busy={busy} />
            </>
          )}

          {slide.type === 'comparison' && (
            <>
              <ul className="topic-slide-parties" aria-label="Formaciones comparadas">
                {slide.parties.map((party) => <li className="party-mark" key={party}>{carouselParties[party]}</li>)}
              </ul>
              <ul className="topic-slide-measures">
                {slide.measures.map(({ description, sources }) => (
                  <li key={description}>
                    <details>
                      <summary><CircleCheck size={16} aria-hidden="true" /> <span>{description}</span><ChevronRight size={16} aria-hidden="true" /></summary>
                      <div className="topic-slide-sources">
                        {sources.map((source) => <SourceLink key={source.party} source={source} />)}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
              <p className="muted text-sm">Abre las fuentes para ver el alcance de cada propuesta.</p>
            </>
          )}

          {slide.type === 'examples' && <IndividualProposals />}

          {slide.type === 'start' && (
            <>
              <p className="muted">Escribe un tema y compara las propuestas de los programas que elijas.</p>
              <a href="#comparar" className="button button-secondary">Ir al comparador <ArrowRight size={18} aria-hidden="true" /></a>
            </>
          )}
        </div>
      </div>

      <footer className="topic-carousel-footer">
        <div className="topic-carousel-controls" onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          move(event.key === 'ArrowLeft' ? -1 : 1);
        }}>
          <button type="button" className="topic-carousel-direction" aria-label="Pantalla anterior" aria-controls="topic-carousel-slide"
            aria-disabled={position === 0} onClick={() => move(-1)}>
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <div className="topic-carousel-dots" role="group" aria-label="Elegir pantalla">
            {slides.map(({ title }, index) => (
              <button type="button" key={title} aria-label={`Pantalla ${index + 1} de ${slides.length}`}
                aria-controls="topic-carousel-slide" aria-current={position === index ? 'step' : undefined}
                onClick={() => setPosition(index)}><span aria-hidden="true" /></button>
            ))}
          </div>
          <button type="button" className="topic-carousel-direction" aria-label="Pantalla siguiente" aria-controls="topic-carousel-slide"
            aria-disabled={position === slides.length - 1} onClick={() => move(1)}>
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
        <a href="#programas" className="topic-carousel-skip">Saltar introducción</a>
      </footer>
    </section>
  );
}

function IndividualProposals() {
  const listRef = useRef<HTMLUListElement>(null);
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focusInside, setFocusInside] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia(reducedMotionQuery).matches);
  const playing = visible && !paused && !hovered && !focusInside && !reducedMotion;

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.intersectionRatio >= .5), { threshold: .5 });
    observer.observe(list);
    const preference = window.matchMedia(reducedMotionQuery);
    const updatePreference = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', updatePreference);
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', updatePreference);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setStep((current) => current + 1), timePerProposal);
    return () => window.clearTimeout(timer);
  }, [playing, step]);

  function move(direction: -1 | 1) {
    setPaused(true);
    setStep((current) => current + direction);
  }

  return (
    <>
      <ul className="topic-slide-examples-list" id="individual-proposals" ref={listRef} aria-label="Propuestas individuales"
        aria-live={paused || reducedMotion ? 'polite' : 'off'}
        onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocusInside(true)} onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocusInside(false);
        }}>
        {individualExamples.map(({ party, measures }) => {
          const activeIndex = ((step % measures.length) + measures.length) % measures.length;
          return (
            <li key={party}>
              <span className="party-mark">{carouselParties[party]}</span>
              <div className="topic-slide-example-measures">
                {measures.map(({ description }, index) => (
                  <p key={description} data-active={index === activeIndex}>{description}</p>
                ))}
              </div>
              <SourceLink source={{ party, page: measures[activeIndex].page }} includeParty={false} />
            </li>
          );
        })}
      </ul>
      <div className="topic-slide-playback" role="group" aria-label="Controles de las propuestas individuales">
        <button type="button" className="topic-slide-step" aria-controls="individual-proposals" aria-label="Propuestas anteriores"
          onClick={() => move(-1)}><ChevronLeft size={16} aria-hidden="true" /></button>
        {!reducedMotion && (
          <button type="button" aria-controls="individual-proposals" onClick={() => setPaused((current) => !current)}>
            {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
            {paused ? 'Reanudar propuestas' : 'Pausar propuestas'}
          </button>
        )}
        <button type="button" className="topic-slide-step" aria-controls="individual-proposals" aria-label="Siguientes propuestas"
          onClick={() => move(1)}><ChevronRight size={16} aria-hidden="true" /></button>
      </div>
    </>
  );
}

function SourceLink({ source, includeParty = true }: { source: CarouselSource; includeParty?: boolean }) {
  const name = carouselParties[source.party];
  const label = `${includeParty ? `${name} · ` : ''}Pág. ${source.page}`;
  return (
    <a href={pdfUrl(source.party, source.page)} target="_blank" rel="noreferrer" className="text-link"
      aria-label={`${label} del PDF${includeParty ? '' : ` de ${name}`}`}>
      {label}
    </a>
  );
}
