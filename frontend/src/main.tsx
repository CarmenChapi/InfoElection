import './styles.css';
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { analyticsConfigured, applyAnalyticsConsent, consentKey, cookiePolicyPath, readCookieChoice, saveCookieChoice } from './cookieAnalytics';
import type { CookieChoice } from './cookieAnalytics';
import { CookieNotice } from './CookieNotice';
import { CookiePolicy } from './CookiePolicy';

function Site() {
  const isPolicyPage = location.pathname.replace(/\/+$/, '') === cookiePolicyPath;
  const [choice, setChoice] = useState(readCookieChoice);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const preferenceTrigger = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isPolicyPage) document.title = 'Política de cookies · InfoElection';
  }, [isPolicyPage]);

  useEffect(() => {
    applyAnalyticsConsent(choice);
  }, [choice]);

  useEffect(() => {
    function syncChoice(event: StorageEvent) {
      if (event.key === consentKey || event.key === null) setChoice(readCookieChoice());
    }

    window.addEventListener('storage', syncChoice);
    return () => window.removeEventListener('storage', syncChoice);
  }, []);

  function openPreferences() {
    preferenceTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPreferencesOpen(true);
  }

  function closePreferences() {
    setPreferencesOpen(false);
    preferenceTrigger.current?.focus({ preventScroll: true });
    preferenceTrigger.current = null;
  }

  function choose(next: CookieChoice) {
    saveCookieChoice(next);
    applyAnalyticsConsent(next);
    setChoice(next);
    closePreferences();
  }

  const openCookiePreferences = analyticsConfigured ? openPreferences : undefined;
  return (
    <>
      {analyticsConfigured && (choice === null || preferencesOpen) && (
        <CookieNotice
          focusActions={preferencesOpen}
          onChoose={choose}
          onClose={preferencesOpen && choice !== null ? closePreferences : undefined}
        />
      )}
      {isPolicyPage ? <CookiePolicy onOpenPreferences={openCookiePreferences} />
        : <App onOpenCookiePreferences={openCookiePreferences} />}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Site /></StrictMode>);
