import { useEffect, useRef } from 'react';
import { cookiePolicyPath, cookiePublisher } from './cookieAnalytics';
import type { CookieChoice } from './cookieAnalytics';

export function CookieNotice({ focusActions, onChoose, onClose }: {
  focusActions: boolean;
  onChoose: (choice: CookieChoice) => void;
  onClose?: () => void;
}) {
  const rejectButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focusActions) rejectButton.current?.focus({ preventScroll: true });
  }, [focusActions]);

  return (
    <section className="cookie-notice" aria-labelledby="cookie-notice-title" onKeyDown={(event) => {
      if (event.key === 'Escape' && onClose) onClose();
    }}>
      <h2 id="cookie-notice-title">Cookies de análisis</h2>
      <p className="muted">
        {cookiePublisher} usa Google Analytics para medir las visitas a InfoElection si lo aceptas.
        Guardamos tu elección en este navegador.
      </p>
      <a className="text-link" href={cookiePolicyPath}>Política de cookies</a>
      <div className="cookie-notice-actions">
        <button ref={rejectButton} type="button" className="button button-outline" onClick={() => onChoose('rejected')}>Rechazar cookies</button>
        <button type="button" className="button button-outline" onClick={() => onChoose('accepted')}>Aceptar cookies</button>
      </div>
      {onClose && <button type="button" className="text-link cookie-notice-close" onClick={onClose}>Cerrar preferencias</button>}
    </section>
  );
}
