import { useEffect, useState } from 'react';
import { request } from './api';

const displayedTopicCount = 3;

export function PopularTopics({ completedQueries, busy, onSelect }: {
  completedQueries: number;
  busy: boolean;
  onSelect: (topic: string) => void;
}) {
  const [topics, setTopics] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    request<{ topics: { topic: string }[] }>(`/statistics/topics/top?limit=${displayedTopicCount + 1}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(({ topics: ranked }) => {
        if (controller.signal.aborted) return;
        setTopics(ranked.length > displayedTopicCount ? ranked.slice(0, displayedTopicCount).map(({ topic }) => topic) : []);
      })
      .catch(() => { if (!controller.signal.aborted) setTopics([]); });
    return () => controller.abort();
  }, [completedQueries]);

  if (!topics.length) return null;

  return (
    <section className="popular-topics" aria-labelledby="popular-topics-title">
      <h2 id="popular-topics-title">Temas más consultados</h2>
      <ul className="popular-topics-list" role="list">
        {topics.map((topic) => (
          <li key={topic}>
            <a className="topic-chip" href="#topic" aria-disabled={busy || undefined} onClick={(event) => {
              if (busy) event.preventDefault();
              else onSelect(topic);
            }}>{topic}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}
