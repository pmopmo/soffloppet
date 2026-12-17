// Validation of the registration form (FR-03). Runs on the server; the form's HTML attributes
// (required, maxlength) give the same rules in the browser without JavaScript.

import { unprintableChars } from "../pdf/render";
import type { RaceClass } from "./events";
import { TOKEN_PATTERN } from "./tokens";

export const NAME_MAX = 60;
export const GREETING_MAX = 60;

export type Style = "klassisk" | "fristil";

export interface RegistrationInput {
  displayName: string;
  raceClassCode: string;
  style: string;
  greeting: string;
  rightToName: boolean;
  token: string;
}

export interface ValidRegistration {
  displayName: string;
  raceClass: RaceClass;
  style: Style | null;
  greeting: string | null;
  token: string;
}

export type FieldName = "displayName" | "raceClass" | "style" | "greeting" | "rightToName" | "form";
export type FieldErrors = Partial<Record<FieldName, string>>;

export type ValidationResult =
  { ok: true; value: ValidRegistration } | { ok: false; errors: FieldErrors };

// Control, format (zero-width, bidi overrides), private-use, unassigned and separator
// characters other than the ordinary space are never allowed in names.
const FORBIDDEN_CHARS = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/u;

/** NFC-normalise, trim and collapse runs of whitespace into one ordinary space. */
export function normalizeText(raw: string): string {
  return raw.normalize("NFC").replace(/\s+/gu, " ").trim();
}

/** Length in Unicode code points, which is what SQLite's length() counts. */
export const codePointLength = (s: string): number => [...s].length;

function checkText(
  raw: string,
  max: number,
  label: {
    empty: string;
    tooLong: string;
    invalid: string;
    unprintable: (chars: string) => string;
  },
  required: boolean,
): { value: string | null; error?: string } {
  if (FORBIDDEN_CHARS.test(raw.replace(/[\t\r\n]/g, " ")))
    return { value: null, error: label.invalid };
  const value = normalizeText(raw);
  if (value === "") return required ? { value: null, error: label.empty } : { value: null };
  if (codePointLength(value) > max) return { value: null, error: label.tooLong };
  if (!/\p{L}|\p{N}/u.test(value)) return { value: null, error: label.invalid };
  // Everything must be printable on the PDFs (Latin subset of the embedded font, stage 3).
  const bad = unprintableChars(value);
  if (bad.length > 0) return { value: null, error: label.unprintable(bad.slice(0, 3).join(" ")) };
  return { value };
}

export function validateRegistration(
  input: RegistrationInput,
  classes: readonly RaceClass[],
): ValidationResult {
  const errors: FieldErrors = {};

  const name = checkText(
    input.displayName,
    NAME_MAX,
    {
      empty: "Ange deltagarens namn.",
      tooLong: `Namnet får vara högst ${NAME_MAX} tecken.`,
      invalid:
        "Namnet innehåller tecken som inte kan skrivas ut. Använd bokstäver, siffror och vanliga skiljetecken.",
      unprintable: (chars) =>
        `Namnet innehåller tecken som inte kan skrivas ut på startbeviset (${chars}). Använd latinska bokstäver, till exempel å, ä, ö, é, ü eller ł.`,
    },
    true,
  );
  if (name.error) errors.displayName = name.error;

  const raceClass = classes.find((c) => c.code === input.raceClassCode);
  if (!raceClass) errors.raceClass = "Välj en tävlingsklass.";

  let style: Style | null = null;
  if (input.style === "klassisk" || input.style === "fristil") style = input.style;
  else if (input.style !== "" && input.style !== "ingen") errors.style = "Välj en giltig stil.";

  const greeting = checkText(
    input.greeting,
    GREETING_MAX,
    {
      empty: "",
      tooLong: `Hälsningen får vara högst ${GREETING_MAX} tecken.`,
      invalid: "Hälsningen innehåller tecken som inte kan skrivas ut.",
      unprintable: (chars) =>
        `Hälsningen innehåller tecken som inte kan skrivas ut på gåvobeviset (${chars}). Använd latinska bokstäver.`,
    },
    false,
  );
  if (greeting.error) errors.greeting = greeting.error;

  if (!input.rightToName) {
    errors.rightToName = "Bekräfta att du har rätt att anmäla deltagaren med det här namnet.";
  }

  if (!TOKEN_PATTERN.test(input.token)) {
    errors.form = "Formuläret är för gammalt eller ofullständigt. Ladda om sidan och försök igen.";
  }

  if (Object.keys(errors).length > 0 || !name.value || !raceClass) return { ok: false, errors };
  return {
    ok: true,
    value: {
      displayName: name.value,
      raceClass,
      style,
      greeting: greeting.value,
      token: input.token,
    },
  };
}
