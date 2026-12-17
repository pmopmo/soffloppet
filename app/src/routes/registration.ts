import { getPublicRaceBySlug, listRaceClasses } from "../db/events";
import { createRegistration } from "../db/registrations";
import { isRegistrationOpen, type RaceClass, type RaceEvent } from "../domain/events";
import {
  type FieldErrors,
  type FieldName,
  GREETING_MAX,
  NAME_MAX,
  validateRegistration,
} from "../domain/registration";
import { generateAccessToken } from "../domain/tokens";
import {
  htmlResponse,
  isSameOriginPost,
  markPrivate,
  readSmallForm,
  redirect,
  textResponse,
} from "../http";
import { eventFacts } from "../views/event";
import { html, type SafeHtml } from "../views/html";
import { page } from "../views/layout";
import { notFoundPage } from "./errors";

interface FormValues {
  displayName: string;
  raceClassCode: string;
  style: string;
  greeting: string;
  rightToName: boolean;
  token: string;
}

const EMPTY: Omit<FormValues, "token"> = {
  displayName: "",
  raceClassCode: "",
  style: "",
  greeting: "",
  rightToName: false,
};

const FIELD_IDS: Record<FieldName, string> = {
  displayName: "displayName",
  raceClass: `raceClass-first`,
  style: "style-none",
  greeting: "greeting",
  rightToName: "rightToName",
  form: "registration-form",
};

function errorText(errors: FieldErrors, field: FieldName): SafeHtml {
  const msg = errors[field];
  return msg ? html`<p class="field-error" id="${field}-error">${msg}</p>` : html``;
}

const describedBy = (errors: FieldErrors, field: FieldName, hint?: string) =>
  [hint, errors[field] ? `${field}-error` : undefined].filter(Boolean).join(" ") || undefined;

function attr(name: string, value: string | undefined): SafeHtml {
  return value ? html` ${name}="${value}"` : html``;
}

function registrationForm(
  event: RaceEvent,
  classes: readonly RaceClass[],
  values: FormValues,
  errors: FieldErrors,
): SafeHtml {
  const errorList = Object.entries(errors) as [FieldName, string][];
  return html`<div class="container stack">
<nav class="breadcrumb" aria-label="Brödsmulor"><a href="/">Startsida</a> / <a href="/lopp/${event.slug}">${event.title}</a> / Anmälan</nav>
<header>
  <h1>Anmälan till ${event.title}</h1>
  ${eventFacts(event)}
</header>
${
  errorList.length > 0
    ? html`<div class="error-summary" role="alert" tabindex="-1">
  <h2>Anmälan kunde inte skickas</h2>
  <ul>${errorList.map(([field, msg]) => html`<li><a href="#${FIELD_IDS[field]}">${msg}</a></li>`)}</ul>
</div>`
    : ""
}
<form id="registration-form" class="form" method="post" action="/lopp/${event.slug}/anmalan">
  <input type="hidden" name="token" value="${values.token}">

  <div class="field${errors.displayName ? " field--error" : ""}">
    <label for="displayName">Deltagarens namn <span class="required">(obligatoriskt)</span></label>
    <p class="hint" id="displayName-hint">Skrivs ut på startbeviset och nummerlappen. Högst ${NAME_MAX} tecken. Visas aldrig offentligt.</p>
    ${errorText(errors, "displayName")}
    <input id="displayName" name="displayName" type="text" required maxlength="${NAME_MAX}" autocomplete="name" value="${values.displayName}"${attr("aria-describedby", describedBy(errors, "displayName", "displayName-hint"))}${errors.displayName ? html` aria-invalid="true"` : ""}>
  </div>

  <fieldset class="field${errors.raceClass ? " field--error" : ""}"${attr("aria-describedby", describedBy(errors, "raceClass"))}>
    <legend>Tävlingsklass <span class="required">(obligatoriskt)</span></legend>
    ${errorText(errors, "raceClass")}
    ${classes.map(
      (c, i) => html`<div class="choice">
      <input type="radio" id="${i === 0 ? "raceClass-first" : `raceClass-${c.code}`}" name="raceClass" value="${c.code}" required${values.raceClassCode === c.code ? html` checked` : ""}>
      <label for="${i === 0 ? "raceClass-first" : `raceClass-${c.code}`}"><strong>${c.label}</strong> <span class="hint">${c.description}</span></label>
    </div>`,
    )}
  </fieldset>

  <fieldset class="field${errors.style ? " field--error" : ""}">
    <legend>Stil</legend>
    ${errorText(errors, "style")}
    <div class="choice"><input type="radio" id="style-none" name="style" value="ingen"${values.style === "" || values.style === "ingen" ? html` checked` : ""}><label for="style-none">Bestäms på tävlingsdagen</label></div>
    <div class="choice"><input type="radio" id="style-klassisk" name="style" value="klassisk"${values.style === "klassisk" ? html` checked` : ""}><label for="style-klassisk">Klassisk stil <span class="hint">pinnsoffa</span></label></div>
    <div class="choice"><input type="radio" id="style-fristil" name="style" value="fristil"${values.style === "fristil" ? html` checked` : ""}><label for="style-fristil">Fristil <span class="hint">valfri möbel av soffkaraktär</span></label></div>
  </fieldset>

  <div class="field${errors.greeting ? " field--error" : ""}">
    <label for="greeting">Hälsning på gåvoutskriften <span class="optional">(valfritt)</span></label>
    <p class="hint" id="greeting-hint">Om du ger bort startplatsen, till exempel ”God jul, Anna! Från Erik”. Högst ${GREETING_MAX} tecken.</p>
    ${errorText(errors, "greeting")}
    <input id="greeting" name="greeting" type="text" maxlength="${GREETING_MAX}" value="${values.greeting}"${attr("aria-describedby", describedBy(errors, "greeting", "greeting-hint"))}${errors.greeting ? html` aria-invalid="true"` : ""}>
  </div>

  <div class="field${errors.rightToName ? " field--error" : ""}">
    ${errorText(errors, "rightToName")}
    <div class="choice">
      <input type="checkbox" id="rightToName" name="rightToName" value="ja" required${values.rightToName ? html` checked` : ""}${attr("aria-describedby", describedBy(errors, "rightToName"))}>
      <label for="rightToName">Jag har rätt att anmäla deltagaren med det här namnet.</label>
    </div>
  </div>

  <p class="hint">Vi sparar bara namnet och dina val ovan, inga kontaktuppgifter. Inga namn visas offentligt. <a href="/integritet">Så hanterar vi uppgifterna</a>.</p>
  <p><button class="button" type="submit">Skicka anmälan</button></p>
</form>
</div>`;
}

function closedPage(event: RaceEvent, status: number): Response {
  const body = html`<div class="container stack">
  <h1>Anmälan till ${event.title} är stängd</h1>
  <p>Anmälan tas inte längre emot. Vila i väntan på nästa lopp. <a href="/">Till startsidan</a></p>
</div>`;
  return htmlResponse(page({ title: "Anmälan stängd", body }), { status });
}

async function loadOpenEvent(env: Env, slug: string, now: Date) {
  const event = await getPublicRaceBySlug(env.DB, slug);
  if (!event) return { kind: "missing" as const };
  if (!isRegistrationOpen(event, now)) return { kind: "closed" as const, event };
  return { kind: "open" as const, event, classes: await listRaceClasses(env.DB, event.id) };
}

export async function registrationFormPage(env: Env, slug: string, now = new Date()) {
  const loaded = await loadOpenEvent(env, slug, now);
  if (loaded.kind === "missing") return notFoundPage();
  if (loaded.kind === "closed") return closedPage(loaded.event, 200);
  // The form carries a fresh token: it becomes the private access token, so the page is private.
  const values: FormValues = { ...EMPTY, token: generateAccessToken() };
  return markPrivate(
    htmlResponse(
      page({
        title: `Anmälan – ${loaded.event.title}`,
        body: registrationForm(loaded.event, loaded.classes, values, {}),
      }),
    ),
  );
}

export async function submitRegistration(
  request: Request,
  env: Env,
  slug: string,
  now = new Date(),
): Promise<Response> {
  if (!isSameOriginPost(request)) return textResponse("Forbidden", 403);
  const form = await readSmallForm(request);
  if (!form) return textResponse("Unsupported or too large form", 413);

  const loaded = await loadOpenEvent(env, slug, now);
  if (loaded.kind === "missing") return notFoundPage();
  if (loaded.kind === "closed") return closedPage(loaded.event, 409);

  const values: FormValues = {
    displayName: form.get("displayName") ?? "",
    raceClassCode: form.get("raceClass") ?? "",
    style: form.get("style") ?? "",
    greeting: form.get("greeting") ?? "",
    rightToName: form.get("rightToName") === "ja",
    token: form.get("token") ?? "",
  };
  const result = validateRegistration(values, loaded.classes);
  if (!result.ok) {
    // Keep the same token so a corrected resubmission is still one registration.
    const token = result.errors.form ? generateAccessToken() : values.token;
    return markPrivate(
      htmlResponse(
        page({
          title: `Rätta anmälan – ${loaded.event.title}`,
          body: registrationForm(loaded.event, loaded.classes, { ...values, token }, result.errors),
        }),
        { status: 422 },
      ),
    );
  }

  const { publicId } = await createRegistration(env.DB, loaded.event.id, result.value);
  return redirect(`/anmalan/${publicId}?token=${result.value.token}`);
}
