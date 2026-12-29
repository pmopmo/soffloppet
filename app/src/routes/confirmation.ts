import type { RegistrationView } from "../db/registrations";
import { formatSwedishDate, formatSwedishDateRange } from "../domain/dates";
import {
  canReportFinish,
  diplomaAvailable,
  durationToInput,
  type FinishInput,
  formatDuration,
  HOURS_MAX,
  type RacePhase,
  racePhase,
} from "../domain/results";
import { htmlResponse, markPrivate } from "../http";
import { html, type SafeHtml } from "../views/html";
import { page } from "../views/layout";
import { authorize, notFoundPrivate, styleLabel } from "./access";

/** A finish form that failed validation, shown again with the visitor's input. */
export interface FinishFormState {
  values: FinishInput;
  error: string;
}

export async function confirmationPage(request: Request, env: Env, publicId: string) {
  const access = await authorize(request, env, publicId);
  if (!access) return notFoundPrivate();
  return renderConfirmation(new URL(request.url).origin, access.reg, access.token);
}

function finishSection(
  reg: RegistrationView,
  token: string,
  phase: RacePhase,
  state?: FinishFormState,
): SafeHtml {
  const base = `/anmalan/${reg.publicId}`;
  if (!canReportFinish(phase)) {
    return html`<section id="malgang" aria-labelledby="finish-title">
  <h2 id="finish-title">Målgång</h2>
  ${state ? html`<p class="field-error" role="alert">${state.error}</p>` : ""}
  <p>Loppet startar ${formatSwedishDate(reg.eventStartsOn)}. Från och med då rapporterar du målgången här, när du har rest dig ur soffan. Då får du också ditt diplom.</p>
</section>`;
  }
  const finished = reg.result?.status === "finished";
  const values = state?.values ?? durationToInput(reg.result?.durationSeconds ?? null);
  const time =
    reg.result?.durationSeconds != null
      ? formatDuration(reg.result.durationSeconds)
      : "Ingen tid angiven";
  const invalid = state ? html` aria-invalid="true" aria-describedby="finish-error"` : html``;
  return html`<section id="malgang" aria-labelledby="finish-title">
  <h2 id="finish-title">Målgång</h2>
  <dl class="facts">
    <div><dt>Status</dt><dd>${finished ? "I mål" : "Pågående"}</dd></div>
    ${finished ? html`<div><dt>Sluttid</dt><dd>${time}</dd></div>` : ""}
  </dl>
  ${
    finished
      ? html`<p>Grattis till fullföljt lopp! Diplomet finns bland utskrifterna nedan. Blev tiden fel? Ändra den här.</p>`
      : html`<p>Du går i mål när du reser dig ur soffan. Rapportera det här${phase === "after" ? ", även nu i efterhand" : ""}. Sluttiden är frivillig och kontrolleras inte. Det orkar ingen.</p>`
  }
  <form method="post" action="${base}/malgang" class="form">
    <input type="hidden" name="token" value="${token}">
    <fieldset class="field${state ? " field--error" : ""}">
      <legend>Sluttid <span class="optional">(valfritt)</span></legend>
      <p class="hint" id="finish-hint">Lämna tomt om du inte tog tid. Högst ${HOURS_MAX} timmar.</p>
      ${state ? html`<p class="field-error" id="finish-error" role="alert">${state.error}</p>` : ""}
      <div class="time-fields">
        <div><label for="finish-hours">Timmar</label>
        <input id="finish-hours" name="hours" type="text" inputmode="numeric" maxlength="3" autocomplete="off" value="${values.hours}"${invalid}></div>
        <div><label for="finish-minutes">Minuter</label>
        <input id="finish-minutes" name="minutes" type="text" inputmode="numeric" maxlength="2" autocomplete="off" value="${values.minutes}"${invalid}></div>
      </div>
    </fieldset>
    <button type="submit" class="button">${finished ? "Spara ny sluttid" : "Rapportera målgång"}</button>
  </form>
</section>`;
}

export function renderConfirmation(
  origin: string,
  reg: RegistrationView,
  token: string,
  options: { finish?: FinishFormState; status?: number; now?: Date } = {},
): Response {
  const base = `/anmalan/${reg.publicId}`;
  const privateLink = `${origin}${base}?token=${token}`;
  const pdf = (file: string) => `${base}/${file}.pdf?token=${token}`;
  const date = reg.eventDateLabel ?? formatSwedishDateRange(reg.eventStartsOn, reg.eventEndsOn);
  const phase = racePhase(reg.eventStartsOn, reg.eventEndsOn, options.now);
  const finished = reg.result?.status === "finished";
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

${finishSection(reg, token, phase, options.finish)}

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
    <li><a class="button button--secondary" href="${pdf("gavobevis")}">Gåvobevis (PDF, A4)</a> <span class="hint">Om du ger bort startplatsen${reg.greeting ? ", med din hälsning" : ""}. Gåvobeviset har en QR-kod med den privata länken, så att mottagaren själv kan rapportera målgång och hämta nummerlapp och diplom. Den som har gåvobeviset kan alltså också se, ändra och radera anmälan.</span></li>
    ${
      diplomaAvailable(finished, phase)
        ? html`<li><a class="button" href="${pdf("diplom")}">Diplom (PDF, A4)</a>${finished ? "" : html` <span class="hint">Loppet är slut, men du ligger kvar. Diplomet intygar det.</span>`}</li>`
        : html`<li class="hint">Diplomet finns här när du har rapporterat målgång.</li>`
    }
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
  return markPrivate(
    htmlResponse(page({ title: "Anmälan bekräftad", body }), { status: options.status ?? 200 }),
  );
}
