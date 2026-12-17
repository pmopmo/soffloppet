import { deleteRegistration, findRegistrationByPublicId } from "../db/registrations";
import { digestsEqual, PUBLIC_ID_PATTERN, sha256Hex, TOKEN_PATTERN } from "../domain/tokens";
import { htmlResponse, isSameOriginPost, markPrivate, readSmallForm, textResponse } from "../http";
import { html } from "../views/html";
import { page } from "../views/layout";
import { notFoundPrivate } from "./access";

/**
 * POST /anmalan/:publicId/radera (spec §5). The token comes in the form body (the
 * confirmation page puts it in a hidden field), and the visitor must tick a confirmation
 * box, so a stray click or a link can't delete anything.
 */
export async function deleteRegistrationRoute(request: Request, env: Env, publicId: string) {
  if (!isSameOriginPost(request)) return textResponse("Forbidden", 403);
  const form = await readSmallForm(request);
  if (!form) return textResponse("Unsupported or too large form", 413);

  const token = form.get("token") ?? "";
  if (!PUBLIC_ID_PATTERN.test(publicId) || !TOKEN_PATTERN.test(token)) return notFoundPrivate();
  const reg = await findRegistrationByPublicId(env.DB, publicId);
  if (!reg || !digestsEqual(await sha256Hex(token), reg.accessTokenHash)) return notFoundPrivate();

  if (form.get("confirm") !== "ja") {
    const back = `/anmalan/${reg.publicId}?token=${token}#radera`;
    const body = html`<div class="container stack">
  <h1>Bekräfta raderingen</h1>
  <p role="alert">Kryssa i rutan för att bekräfta att anmälan ska raderas.</p>
  <p><a href="${back}">Tillbaka till anmälan</a></p>
</div>`;
    return markPrivate(htmlResponse(page({ title: "Bekräfta raderingen", body }), { status: 422 }));
  }

  await deleteRegistration(env.DB, reg.publicId);
  const body = html`<div class="container stack">
  <h1>Anmälan är raderad</h1>
  <p>Anmälan till ${reg.eventTitle} och deltagarens namn är borttagna. Den privata länken och PDF:erna fungerar inte längre.</p>
  <p>Startnummer ${reg.bibNumber} delas inte ut igen. Raderade uppgifter finns kvar i databasens återställningshistorik i högst 7 dagar och försvinner sedan helt.</p>
  <p><a href="/">Till startsidan</a></p>
</div>`;
  return markPrivate(htmlResponse(page({ title: "Anmälan är raderad", body })));
}
