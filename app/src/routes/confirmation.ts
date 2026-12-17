import { findRegistrationByPublicId } from "../db/registrations";
import { formatSwedishDateRange } from "../domain/dates";
import { digestsEqual, PUBLIC_ID_PATTERN, sha256Hex, TOKEN_PATTERN } from "../domain/tokens";
import { htmlResponse, markPrivate } from "../http";
import { html } from "../views/html";
import { page } from "../views/layout";

const STYLE_LABELS = { klassisk: "Klassisk stil", fristil: "Fristil" } as const;

/** A wrong ID or token gets exactly the same answer, so nothing leaks about which exists. */
function notFoundPrivate(): Response {
  const body = html`<div class="container stack">
  <h1>Anmälan hittades inte</h1>
  <p>Länken är ogiltig eller ofullständig. Kontrollera att du har kopierat hela länken.</p>
</div>`;
  return markPrivate(htmlResponse(page({ title: "Anmälan hittades inte", body }), { status: 404 }));
}

export async function confirmationPage(request: Request, env: Env, publicId: string) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") ?? "";
  if (!PUBLIC_ID_PATTERN.test(publicId) || !TOKEN_PATTERN.test(token)) return notFoundPrivate();

  const reg = await findRegistrationByPublicId(env.DB, publicId);
  if (!reg || !digestsEqual(await sha256Hex(token), reg.accessTokenHash)) return notFoundPrivate();

  const privateLink = `${url.origin}/anmalan/${reg.publicId}?token=${token}`;
  const date = reg.eventDateLabel ?? formatSwedishDateRange(reg.eventStartsOn, reg.eventEndsOn);
  const body = html`<div class="container stack">
<section class="confirmation" aria-labelledby="confirmation-title">
  <p class="eyebrow">Anmälan bekräftad</p>
  <h1 id="confirmation-title">Välkommen till ${reg.eventTitle}, ${reg.displayName}!</h1>
  <p class="bib" aria-label="Startnummer ${reg.bibNumber}"><span class="bib__label">Startnummer</span> <span class="bib__number">${reg.bibNumber}</span></p>
  <dl class="facts">
    <div><dt>Deltagare</dt><dd>${reg.displayName}</dd></div>
    <div><dt>Lopp</dt><dd>${reg.eventTitle}</dd></div>
    <div><dt>Datum</dt><dd>${date}</dd></div>
    <div><dt>Klass</dt><dd>${reg.raceClassLabel}</dd></div>
    <div><dt>Stil</dt><dd>${reg.style ? STYLE_LABELS[reg.style] : "Bestäms på tävlingsdagen"}</dd></div>
    ${reg.greeting ? html`<div><dt>Hälsning</dt><dd>${reg.greeting}</dd></div>` : ""}
  </dl>
</section>

<section aria-labelledby="link-title">
  <h2 id="link-title">Din privata länk</h2>
  <p>Spara länken. Den är det enda sättet att komma tillbaka till anmälan och hämta startbevis och nummerlapp. Vi har ingen e-postadress att skicka den till.</p>
  <p><label for="private-link">Privat länk</label></p>
  <input id="private-link" class="link-field" type="text" readonly value="${privateLink}">
  <p class="warning"><strong>Dela inte länken med någon du inte vill ska se anmälan.</strong> Den som har länken kan se uppgifterna.</p>
</section>

<section aria-labelledby="prints-title">
  <h2 id="prints-title">Startbevis och nummerlapp</h2>
  <p>Utskrifterna förbereds av tävlingsledningen. De kan hämtas via din privata länk när de är klara.</p>
</section>
</div>`;
  return markPrivate(htmlResponse(page({ title: "Anmälan bekräftad", body })));
}
