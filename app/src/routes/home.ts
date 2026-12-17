import { getFeaturedEvent, listRaceClasses } from "../db/events";
import { formatSwedishDateRange, swedishToday } from "../domain/dates";
import { isRegistrationOpen } from "../domain/events";
import { htmlResponse } from "../http";
import { html } from "../views/html";
import { page } from "../views/layout";

export async function homePage(env: Env, now: Date = new Date()): Promise<Response> {
  const event = await getFeaturedEvent(env.DB, swedishToday(now));
  const classes = event ? await listRaceClasses(env.DB, event.id) : [];
  const open = event ? isRegistrationOpen(event, now) : false;

  const eventSection = event
    ? html`<section class="event-card" aria-labelledby="event-title">
  <p class="eyebrow">${open ? "Anmälan öppen" : "Anmälan stängd"}</p>
  <h2 id="event-title">${event.title}</h2>
  <dl class="facts">
    <div><dt>Datum</dt><dd>${formatSwedishDateRange(event.startsOn, event.endsOn)}</dd></div>
    <div><dt>Distans</dt><dd>0 meter</dd></div>
    <div><dt>Underlag</dt><dd>Valfri soffa</dd></div>
    <div><dt>Avgift</dt><dd>Gratis</dd></div>
  </dl>
  <p>${event.description}</p>
  ${
    open
      ? html`<p><a class="button" href="/lopp/${event.slug}/anmalan">Anmäl dig gratis</a></p>`
      : html`<p class="muted">Anmälan till ${event.title} är stängd. Vila i väntan på nästa lopp.</p>`
  }
</section>
${
  classes.length > 0
    ? html`<section aria-labelledby="classes-title">
  <h2 id="classes-title">Tävlingsklasser</h2>
  <ul class="class-list">
    ${classes.map((c) => html`<li><strong>${c.label}</strong> <span>${c.description}</span></li>`)}
  </ul>
</section>`
    : ""
}`
    : html`<section class="event-card"><h2>Inga lopp just nu</h2><p>Nästa lopp presenteras när förbundet har vilat färdigt.</p></section>`;

  const body = html`<section class="hero">
  <div class="container">
    <h1>Det enda loppet där du kommer längst genom att stanna kvar.</h1>
    <p class="lead">Soffloppet är ett motionslopp på 0 meter. Start när du känner för det. Målgång när du reser dig.</p>
  </div>
</section>
<div class="container stack">
${eventSection}
<section aria-labelledby="rules-title">
  <h2 id="rules-title">Ur reglementet</h2>
  <ul class="rules">
    <li>Uppvärmning avrådes.</li>
    <li>Deltagare som lämnar soffan riskerar diskvalificering.</li>
    <li>Vätskekontroll sker inom bekvämt räckhåll.</li>
    <li>Nummerlappen ska bäras väl synlig när ingen tittar.</li>
  </ul>
</section>
</div>`;

  return htmlResponse(page({ title: "Soffloppet", body }), { cache: "public" });
}
