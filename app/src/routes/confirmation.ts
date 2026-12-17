import { formatSwedishDateRange } from "../domain/dates";
import { htmlResponse, markPrivate } from "../http";
import { html } from "../views/html";
import { page } from "../views/layout";
import { authorize, notFoundPrivate, styleLabel } from "./access";

export async function confirmationPage(request: Request, env: Env, publicId: string) {
  const access = await authorize(request, env, publicId);
  if (!access) return notFoundPrivate();
  const { reg, token } = access;

  const base = `/anmalan/${reg.publicId}`;
  const privateLink = `${new URL(request.url).origin}${base}?token=${token}`;
  const pdf = (file: string) => `${base}/${file}.pdf?token=${token}`;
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
    <div><dt>Stil</dt><dd>${styleLabel(reg.style)}</dd></div>
    ${reg.greeting ? html`<div><dt>Hälsning</dt><dd>${reg.greeting}</dd></div>` : ""}
  </dl>
</section>

<section aria-labelledby="link-title">
  <h2 id="link-title">Din privata länk</h2>
  <p>Spara länken. Den är det enda sättet att komma tillbaka till anmälan och hämta utskrifterna igen. Vi har ingen e-postadress att skicka den till.</p>
  <p><label for="private-link">Privat länk</label></p>
  <input id="private-link" class="link-field" type="text" readonly value="${privateLink}">
  <p class="warning"><strong>Dela inte länken med någon du inte vill ska se anmälan.</strong> Den som har länken kan se uppgifterna.</p>
</section>

<section aria-labelledby="prints-title">
  <h2 id="prints-title">Utskrifter</h2>
  <p>Skriv ut i svartvitt eller färg. Startbeviset och gåvobeviset är i A4, nummerlappen i A5 (skrivs ut på A4 med "anpassa till sida").</p>
  <ul class="downloads">
    <li><a class="button" href="${pdf("startbevis")}">Startbevis (PDF, A4)</a></li>
    <li><a class="button" href="${pdf("nummerlapp")}">Nummerlapp (PDF, A5)</a></li>
    <li><a class="button button--secondary" href="${pdf("gavobevis")}">Gåvobevis (PDF, A4)</a> <span class="hint">Om du ger bort startplatsen${reg.greeting ? ", med din hälsning" : ""}.</span></li>
  </ul>
</section>

<section id="radera" class="danger-zone" aria-labelledby="delete-title">
  <h2 id="delete-title">Radera anmälan</h2>
  <p>Ångrat dig? Då tar vi bort anmälan och deltagarens namn direkt. Det går inte att ångra, och länken och utskrifterna slutar fungera. Läs mer om <a href="/integritet">hur vi hanterar uppgifterna</a>.</p>
  <form method="post" action="${base}/radera">
    <input type="hidden" name="token" value="${token}">
    <div class="choice">
      <input type="checkbox" id="confirm-delete" name="confirm" value="ja" required>
      <label for="confirm-delete">Ja, radera anmälan för ${reg.displayName}</label>
    </div>
    <button type="submit" class="button button--danger">Radera anmälan</button>
  </form>
</section>
</div>`;
  return markPrivate(htmlResponse(page({ title: "Anmälan bekräftad", body })));
}
