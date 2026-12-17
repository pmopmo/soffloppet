import { formatEventDate, type RaceClass, type RaceEvent } from "../domain/events";
import { html, type SafeHtml } from "./html";

/** The key facts block shared by the home page and the event page. */
export function eventFacts(event: RaceEvent): SafeHtml {
  return html`<dl class="facts">
    <div><dt>Datum</dt><dd>${formatEventDate(event)}</dd></div>
    <div><dt>Distans</dt><dd>0 meter</dd></div>
    <div><dt>Underlag</dt><dd>Valfri soffa</dd></div>
    <div><dt>Avgift</dt><dd>Gratis</dd></div>
  </dl>`;
}

export function classList(classes: readonly RaceClass[]): SafeHtml {
  return html`<ul class="class-list">
    ${classes.map((c) => html`<li><strong>${c.label}</strong> <span>${c.description}</span></li>`)}
  </ul>`;
}

export function closedNotice(event: RaceEvent): SafeHtml {
  return html`<p class="notice">Anmälan till ${event.title} är stängd. Vila i väntan på nästa lopp.</p>`;
}
