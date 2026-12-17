import { htmlResponse } from "../http";
import { html } from "../views/html";
import { page } from "../views/layout";

export function notFoundPage(): Response {
  const body = html`<div class="container stack">
  <h1>Sidan hittades inte</h1>
  <p>Sidan du söker har troligen lagt sig ned en stund. <a href="/">Till startsidan</a></p>
</div>`;
  return htmlResponse(page({ title: "Sidan hittades inte", body }), { status: 404 });
}

export function errorPage(): Response {
  const body = html`<div class="container stack">
  <h1>Något gick fel</h1>
  <p>Ett tekniskt fel uppstod. Funktionärerna har informerats och reser sig så snart de orkar. Försök igen om en stund.</p>
</div>`;
  return htmlResponse(page({ title: "Något gick fel", body }), { status: 500 });
}
