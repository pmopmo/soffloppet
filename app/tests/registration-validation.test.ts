import { describe, expect, it } from "vitest";
import type { RaceClass } from "../src/domain/events";
import {
  codePointLength,
  normalizeText,
  type RegistrationInput,
  validateRegistration,
} from "../src/domain/registration";
import {
  generateAccessToken,
  generatePublicId,
  PUBLIC_ID_PATTERN,
  TOKEN_PATTERN,
} from "../src/domain/tokens";

const classes: RaceClass[] = [
  { id: "rc1", code: "soffelit", label: "Soffelit", description: "" },
  { id: "rc2", code: "ultravila", label: "Ultravila", description: "" },
];

const valid: RegistrationInput = {
  displayName: "Åsa Öberg",
  raceClassCode: "soffelit",
  style: "",
  greeting: "",
  rightToName: true,
  token: generateAccessToken(),
};

const errorsFor = (patch: Partial<RegistrationInput>) => {
  const r = validateRegistration({ ...valid, ...patch }, classes);
  return r.ok ? {} : r.errors;
};

describe("registration validation", () => {
  it("accepts a valid registration and normalises the name", () => {
    const r = validateRegistration({ ...valid, displayName: "  Åsa \t  Öberg  " }, classes);
    expect(r.ok && r.value).toMatchObject({
      displayName: "Åsa Öberg",
      raceClass: { id: "rc1" },
      style: null,
      greeting: null,
    });
  });

  it("normalises decomposed åäö to NFC so stored names compare equal", () => {
    const decomposed = "A\u030asa O\u0308berg";
    expect(normalizeText(decomposed)).toBe("Åsa Öberg");
  });

  it("requires a name, a valid class and the right-to-name confirmation", () => {
    expect(errorsFor({ displayName: "   " })).toHaveProperty("displayName");
    expect(errorsFor({ raceClassCode: "" })).toHaveProperty("raceClass");
    expect(errorsFor({ raceClassCode: "sofflocket-extreme" })).toHaveProperty("raceClass");
    expect(errorsFor({ rightToName: false })).toHaveProperty("rightToName");
  });

  it("limits names to 60 code points (what SQLite counts), not UTF-16 units", () => {
    expect(errorsFor({ displayName: "Å".repeat(60) })).toEqual({});
    expect(errorsFor({ displayName: "Å".repeat(61) })).toHaveProperty("displayName");
    // An emoji is 2 UTF-16 units but 1 code point.
    expect(codePointLength("🛋".repeat(30))).toBe(30);
  });

  it("accepts every Latin name the certificate can print", () => {
    for (const ok of [
      "Łucja Šťastná",
      "Zoë D’Arcy",
      "Jürgen Ødegård",
      "Siobhán Ó Súilleabháin",
      "Ægir Þórsson",
    ]) {
      expect(errorsFor({ displayName: ok }), ok).toEqual({});
    }
  });

  it("rejects names the certificate cannot print, naming the characters", () => {
    const e = errorsFor({ displayName: "Soffan 🛋 王" });
    expect(e.displayName).toContain("kan skrivas ut på startbeviset");
    expect(e.displayName).toContain("🛋");
    expect(e.displayName).toContain("王");
    expect(errorsFor({ displayName: "Дмитрий" })).toHaveProperty("displayName");
    expect(errorsFor({ greeting: "God jul 🎄" }).greeting).toContain("gåvobeviset");
  });

  it("rejects control, zero-width and bidi-override characters", () => {
    for (const bad of ["Åsa\u0000", "Å\u200bsa", "\u202eÅsa", "Åsa\u2028Öberg"]) {
      expect(errorsFor({ displayName: bad }), JSON.stringify(bad)).toHaveProperty("displayName");
    }
  });

  it("rejects names without any letter or digit", () => {
    expect(errorsFor({ displayName: "..." })).toHaveProperty("displayName");
  });

  it("treats style and greeting as optional but validated", () => {
    expect(errorsFor({ style: "ingen" })).toEqual({});
    expect(errorsFor({ style: "klassisk" })).toEqual({});
    expect(errorsFor({ style: "skidor" })).toHaveProperty("style");
    expect(errorsFor({ greeting: "G".repeat(61) })).toHaveProperty("greeting");
    const r = validateRegistration({ ...valid, greeting: " God jul, Anna! " }, classes);
    expect(r.ok && r.value.greeting).toBe("God jul, Anna!");
  });

  it("rejects a missing or malformed form token", () => {
    expect(errorsFor({ token: "" })).toHaveProperty("form");
    expect(errorsFor({ token: "short" })).toHaveProperty("form");
  });
});

describe("tokens", () => {
  it("are random, URL-safe and of the documented size (256-bit token, 96-bit public ID)", () => {
    const tokens = new Set(Array.from({ length: 1000 }, generateAccessToken));
    expect(tokens.size).toBe(1000);
    for (const t of tokens) expect(t).toMatch(TOKEN_PATTERN);
    expect(generatePublicId()).toMatch(PUBLIC_ID_PATTERN);
  });
});
