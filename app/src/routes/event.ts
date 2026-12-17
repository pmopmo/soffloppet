import { getPublicRaceBySlug, listRaceClasses } from "../db/events";
import { isRegistrationOpen } from "../domain/events";
import { htmlResponse } from "../http";
import { classList, closedNotice, eventFacts } from "../views/event";
import { html } from "../views/html";
import { page } from "../views/layout";
import { notFoundPage } from "./errors";

export async function eventPage(env: Env, slug: string, now = new Date()): Promise<Response> {
  const event = await getPublicRaceBySlug(env.DB, slug);
  if (!event) return notFoundPage();
  const classes = await listRaceClasses(env.DB, event.id);
  const open = isRegistrationOpen(event, now);
  const body = html`<div class="container stack">
<nav class="breadcrumb" aria-label="Brödsmulor"><a href="/">Startsida</a> / ${event.title}</nav>
<section class="event-card" aria-labelledby="event-title">
  <p class="eyebrow">${open ? "Anmälan öppen" : "Anmälan stängd"}</p>
  <h1 id="event-title">${event.title}</h1>
  ${eventFacts(event)}
  <p>${event.description}</p>
  ${open ? html`<p><a class="button" href="/lopp/${event.slug}/anmalan">Anmäl dig gratis</a></p>` : closedNotice(event)}
</section>
<section aria-labelledby="classes-title">
  <h2 id="classes-title">Tävlingsklasser</h2>
  ${classList(classes)}
</section>
<section aria-labelledby="styles-title">
  <h2 id="styles-title">Stilar</h2>
  <ul class="class-list">
    <li><strong>Klassisk stil</strong> <span>Pinnsoffa.</span></li>
    <li><strong>Fristil</strong> <span>Valfri möbel av soffkaraktär.</span></li>
  </ul>
</section>
</div>`;
  return htmlResponse(page({ title: event.title, body }), { cache: "public" });
}
