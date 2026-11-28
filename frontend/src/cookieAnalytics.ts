const measurementId = 'G-PJD1B4BH5E';
const disableFlag = `ga-disable-${measurementId}` as const;
const consentDenied = {
  analytics_storage: 'denied',
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
} as const;

export const cookiePolicyPath = '/politica-de-cookies';
export const cookiePublisher = import.meta.env.VITE_COOKIE_PUBLISHER?.trim() || '';
export const cookieContact = 'adalovepixel@gmail.com';
export const consentKey = 'infoelection.cookieConsent.v1';
export const consentDays = 180;
export const analyticsCookies = ['_ga', `_ga_${measurementId.slice(2)}`];
export const analyticsConfigured = Boolean(cookiePublisher);

export type CookieChoice = 'accepted' | 'rejected';

const lifetimeSeconds = consentDays * 24 * 60 * 60;
const analyticsWindow = window as Window & {
  dataLayer?: unknown[];
  [disableFlag]?: boolean;
};
let analyticsInitialized = false;
let analyticsAllowed = false;

// Google tag expects arguments objects on the data layer.
const gtag: (command: string, ...parameters: unknown[]) => void = function () {
  (analyticsWindow.dataLayer ??= []).push(arguments);
};

export function readCookieChoice(): CookieChoice | null {
  try {
    const value = JSON.parse(localStorage.getItem(consentKey) ?? 'null');
    if (value && Number.isFinite(value.expiresAt) && value.expiresAt > Date.now() &&
        (value.choice === 'accepted' || value.choice === 'rejected')) {
      return value.choice;
    }
  } catch {
    // The choice can still be made for this visit if storage is unavailable.
  }
  return null;
}

export function saveCookieChoice(choice: CookieChoice) {
  try {
    localStorage.setItem(consentKey, JSON.stringify({ choice, expiresAt: Date.now() + lifetimeSeconds * 1000 }));
  } catch {
    // The app keeps the choice in memory for this visit.
  }
}

function clearAnalyticsCookies() {
  try {
    const storedNames = new Set(document.cookie.split(';').map((cookie) => cookie.trim().split('=')[0]));
    for (const name of analyticsCookies) {
      if (storedNames.has(name)) document.cookie = `${name}=; Max-Age=0; Path=/`;
    }
  } catch {
    // Some browsers block access to cookies. The tag remains disabled.
  }
}

export function applyAnalyticsConsent(choice: CookieChoice | null) {
  const allow = analyticsConfigured && choice === 'accepted';
  analyticsWindow[disableFlag] = !allow;

  if (!allow) {
    if (analyticsAllowed) gtag('consent', 'update', consentDenied);
    analyticsAllowed = false;
    clearAnalyticsCookies();
    return;
  }
  if (analyticsAllowed) return;

  analyticsAllowed = true;
  if (!analyticsInitialized) gtag('consent', 'default', consentDenied);
  gtag('consent', 'update', { ...consentDenied, analytics_storage: 'granted' });
  if (analyticsInitialized) return;

  analyticsInitialized = true;
  const isPolicyPage = location.pathname.replace(/\/+$/, '') === cookiePolicyPath;
  gtag('js', new Date());
  gtag('config', measurementId, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_domain: 'none',
    cookie_expires: lifetimeSeconds,
    cookie_update: false,
    cookie_flags: 'SameSite=Lax;Secure',
    page_location: location.origin + (isPolicyPage ? cookiePolicyPath : '/'),
    page_referrer: '',
  });

  const script = document.createElement('script');
  script.async = true;
  script.referrerPolicy = 'no-referrer';
  script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
  document.head.appendChild(script);
}
