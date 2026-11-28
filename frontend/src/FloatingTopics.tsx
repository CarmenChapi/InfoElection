import { ArrowRight, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { carouselTopicNames, suggestedTopics } from './topics';

const visibleTopicCount = 5;
const timeBetweenSteps = 1400;
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
const exampleQueries = new Map(suggestedTopics.map(({ name, query }) => [name, query]));

export function FloatingTopics({ onSelect, busy }: { onSelect: (topic: string) => void; busy: boolean }) {
  const areaRef = useRef<HTMLDivElement>(null);
  const [firstTopic, setFirstTopic] = useState(0);
  const [sliding, setSliding] = useState(false);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focusInside, setFocusInside] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia(reducedMotionQuery).matches);
  const moving = visible && !paused && !hovered && !focusInside && !reducedMotion && !busy;
  const topics = Array.from({ length: visibleTopicCount + 1 }, (_, offset) =>
    carouselTopicNames[(firstTopic + offset) % carouselTopicNames.length]);

  function finishStep() {
    setFirstTopic((current) => (current + 1) % carouselTopicNames.length);
    setSliding(false);
  }

  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.intersectionRatio >= .25), { threshold: .25 });
    observer.observe(area);
    const preference = window.matchMedia(reducedMotionQuery);
    const updatePreference = () => {
      setReducedMotion(preference.matches);
      if (preference.matches) setSliding(false);
    };
    preference.addEventListener('change', updatePreference);
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', updatePreference);
    };
  }, []);

  useEffect(() => {
    if (!moving || sliding) return;
    const timer = window.setTimeout(() => setSliding(true), timeBetweenSteps);
    return () => window.clearTimeout(timer);
  }, [moving, sliding]);

  return (
    <div className="topic-floating-topics" ref={areaRef}>
      <div className="topic-slide-window" onMouseEnter={() => {
        setHovered(true);
        setSliding(false);
      }} onMouseLeave={() => setHovered(false)}
        onFocus={() => {
          setFocusInside(true);
          setSliding(false);
        }} onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocusInside(false);
        }}>
        <ul className="topic-slide-links" id="floating-topic-list" aria-label="Temas de consulta"
          data-sliding={sliding} aria-live={paused || reducedMotion ? 'polite' : 'off'}
          onAnimationEnd={(event) => {
            if (sliding && event.target === event.currentTarget) finishStep();
          }}>
          {topics.map((name, index) => (
            <li key={name} inert={index >= visibleTopicCount} aria-hidden={index >= visibleTopicCount || undefined}>
              <a href="#comparar" className="topic-chip" aria-disabled={busy || undefined} onClick={(event) => {
                if (busy) event.preventDefault();
                else onSelect(exampleQueries.get(name) ?? name);
              }}>{name}</a>
            </li>
          ))}
        </ul>
      </div>
      <div className="topic-slide-playback">
        {!reducedMotion && (
          <button type="button" aria-controls="floating-topic-list" onClick={() => {
            setPaused(!paused);
            if (!paused) setSliding(false);
          }}>
            {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
            {paused ? 'Reanudar temas' : 'Pausar temas'}
          </button>
        )}
        <button type="button" aria-controls="floating-topic-list" aria-disabled={sliding || undefined} onClick={() => {
          if (sliding) return;
          setPaused(true);
          if (reducedMotion) finishStep();
          else setSliding(true);
        }}>
          Ver otros temas <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
