import { html, type SafeHtml } from "./html";

export const SITE_NAME = "Soffloppet";
export const ORGANISER = "Svenska Soffloppsförbundet";

interface PageOptions {
  title: string;
  description?: string;
  body: SafeHtml;
}

/** Shared page shell. All visual styling lives in /styles.css (design tokens at the top). */
export function page({ title, description, body }: PageOptions): SafeHtml {
  const fullTitle = title === SITE_NAME ? SITE_NAME : `${title} – ${SITE_NAME}`;
  return html`<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${fullTitle}</title>
<meta name="description" content="${description ?? "Soffloppet – det enda loppet där du kommer längst genom att stanna kvar."}">
<meta name="referrer" content="no-referrer">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<a class="skip-link" href="#main">Hoppa till innehållet</a>
<header class="site-header">
  <div class="container site-header__inner">
    <a class="brand" href="/">
      <span class="brand__name">${SITE_NAME}</span>
      <span class="brand__org">${ORGANISER}</span>
    </a>
  </div>
</header>
<main id="main" class="site-main">
${body}
</main>
<footer class="site-footer">
  <div class="container">
    <p class="fiction-notice"><strong>Observera:</strong> Soffloppet är ett fiktivt evenemang och ett skämt. ${ORGANISER} finns inte på riktigt. Ingen fysisk aktivitet krävs, och ingen bör förväntas.</p>
    <p class="site-footer__meta">© ${SITE_NAME}. Anmälan är gratis. Inga konton, inga betalningar, ingen spårning. <a href="/integritet">Integritet och personuppgifter</a></p>
  </div>
</footer>
</body>
</html>`;
}
