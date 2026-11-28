import { analyticsCookies, consentDays, consentKey, cookieContact, cookiePublisher } from './cookieAnalytics';

export function CookiePolicy({ onOpenPreferences }: { onOpenPreferences?: () => void }) {
  return (
    <main className="shell cookie-policy" aria-labelledby="cookie-policy-title">
      <a className="text-link" href="/">Volver a InfoElection</a>
      <article>
        <h1 className="section-title" id="cookie-policy-title">Política de cookies</h1>
        <p className="muted">Esta política explica qué se guarda en tu navegador cuando visitas InfoElection.</p>
        <section>
          <h2>Responsable y contacto</h2>
          <p>{cookiePublisher
            ? `${cookiePublisher}, programadora freelance independiente, es responsable de InfoElection.`
            : 'InfoElection es un proyecto gestionado por una programadora freelance independiente.'}{' '}
            Para consultas de privacidad o para ejercer tus derechos, escribe a{' '}
            <a href={`mailto:${cookieContact}`}>{cookieContact}</a>.
          </p>
        </section>
        {onOpenPreferences ? (
          <>
            <section>
              <h2>Qué se guarda y para qué</h2>
              <p>El almacenamiento local permite recordar tu elección. Las cookies de Google Analytics se activan con tu consentimiento y se utilizan para medir las visitas y el uso general del sitio.</p>
              <dl className="cookie-policy-storage">
                <div><dt><code>{consentKey}</code></dt>
                  <dd>Almacenamiento local de InfoElection. Se usa para recordar tu elección durante {consentDays} días.</dd></div>
                <div><dt><code>{analyticsCookies[0]}</code></dt>
                  <dd>Cookie de análisis de Google. Distingue navegadores mediante un identificador. Hasta {consentDays} días.</dd></div>
                <div><dt><code>{analyticsCookies[1]}</code></dt>
                  <dd>Cookie de análisis de Google. Mantiene el estado de la sesión de visita. Hasta {consentDays} días.</dd></div>
              </dl>
            </section>
            <section>
              <h2>Google Analytics y tratamiento de datos</h2>
              <p>Google recibe información de navegación para elaborar estadísticas. Puede tratar datos fuera del Espacio Económico Europeo con las garantías que describe en sus{' '}
                <a href="https://policies.google.com/privacy/frameworks?hl=es-es">marcos de transferencia de datos</a>. Consulta también{' '}
                <a href="https://policies.google.com/technologies/partner-sites?hl=es">cómo usa Google los datos de sitios que utilizan sus servicios</a>.
              </p>
            </section>
            <section>
              <h2>Cambiar tu decisión</h2>
              <p>Abre las preferencias de cookies en cualquier momento. Si eliges rechazar, se detiene la medición y se eliminan las cookies analíticas de InfoElection que están en este navegador. También puedes borrar las cookies y el almacenamiento del sitio desde los ajustes de tu navegador.</p>
              <button type="button" className="button button-outline" onClick={onOpenPreferences}>Preferencias de cookies</button>
            </section>
          </>
        ) : (
          <section>
            <h2>Medición de visitas</h2>
            <p>Las cookies de análisis están desactivadas.</p>
          </section>
        )}
      </article>
    </main>
  );
}
