import { findRegistrationByPublicId, type RegistrationView } from "../db/registrations";
import { digestsEqual, PUBLIC_ID_PATTERN, sha256Hex, TOKEN_PATTERN } from "../domain/tokens";
import { htmlResponse, markPrivate } from "../http";
import { html } from "../views/html";
import { page } from "../views/layout";

export const STYLE_LABELS = { klassisk: "Klassisk stil", fristil: "Fristil" } as const;
export const styleLabel = (style: RegistrationView["style"]) =>
  style ? STYLE_LABELS[style] : "Bestäms på tävlingsdagen";

/**
 * The single access check for everything behind a private link: the token must hash to this
 * exact registration's stored hash. Returns null otherwise.
 */
export async function authorizeToken(
  env: Env,
  publicId: string,
  token: string,
): Promise<{ reg: RegistrationView; token: string } | null> {
  if (!PUBLIC_ID_PATTERN.test(publicId) || !TOKEN_PATTERN.test(token)) return null;
  const reg = await findRegistrationByPublicId(env.DB, publicId);
  if (!reg || !digestsEqual(await sha256Hex(token), reg.accessTokenHash)) return null;
  return { reg, token };
}

/** GET pages and PDFs carry the token in the query string. */
export function authorize(request: Request, env: Env, publicId: string) {
  return authorizeToken(env, publicId, new URL(request.url).searchParams.get("token") ?? "");
}

/** A wrong ID or token gets exactly the same answer, so nothing leaks about which exists. */
export function notFoundPrivate(): Response {
  const body = html`<div class="container stack">
  <h1>Anmälan hittades inte</h1>
  <p>Länken är ogiltig eller ofullständig. Kontrollera att du har kopierat hela länken.</p>
</div>`;
  return markPrivate(htmlResponse(page({ title: "Anmälan hittades inte", body }), { status: 404 }));
}
