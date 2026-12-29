import { env, exports } from "cloudflare:workers";
import { PDFArray, PDFDocument, PDFRawStream, type PDFRef } from "pdf-lib";
import { beforeEach, describe, expect, it } from "vitest";
import {
  layoutSlot,
  renderPdf,
  SUPPORTED_CHARS,
  type TemplateName,
  textWidth,
  unprintableChars,
} from "../src/pdf/render";
import { FONTS, TEMPLATES } from "../src/pdf/templates.generated";
import type { FontKey, Slot } from "../src/pdf/types";
import { visitorRequest } from "./helpers";

const A4 = { width: 595.28, height: 841.89 };
const A5_LANDSCAPE = { width: 595.28, height: 419.53 };
const NAMES = [
  "Åsa Öberg",
  "Anna-Karin Ödmark-Åkerström von Würtemberg Ljungqvist Ek",
  "Å".repeat(60),
  "Łucja Šťastná",
  "Zoë D’Arcy (”Soffan”) – 1",
];

const latin1 = (bytes: Uint8Array) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return s;
};
const hexOf = (text: string, font: FontKey) =>
  [...text].map((ch) => (FONTS[font].gid[ch] ?? 0).toString(16).padStart(4, "0")).join("");

/** Parses the PDF and returns page size plus the text-layer content stream we appended. */
async function inspect(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  expect(doc.getPageCount()).toBe(1);
  const page = doc.getPage(0);
  const contents = page.node.Contents();
  if (!(contents instanceof PDFArray)) throw new Error("expected a contents array");
  const last = doc.context.lookup(contents.get(contents.size() - 1) as PDFRef);
  if (!(last instanceof PDFRawStream)) throw new Error("expected a raw stream");
  return { size: page.getSize(), layer: latin1(last.getContents()), title: doc.getTitle() };
}

describe("PDF rendering (template + incremental text layer)", () => {
  const cases: [TemplateName, { width: number; height: number }][] = [
    ["startbevis", A4],
    ["nummerlapp", A5_LANDSCAPE],
    ["gavobevis", A4],
    ["diplom", A4],
  ];

  for (const [name, size] of cases) {
    it(`${name}: valid PDF, right page size, text layer holds the personal data`, async () => {
      const bytes = renderPdf(name, {
        name: "Åsa Öberg",
        bib: "1234",
        event: "Mellandagsvilan 2026",
        date: "26–31 december 2026",
        raceClass: "Soffelit",
        style: "Fristil",
        classStyle: "Soffelit · Fristil",
        greeting: "God jul, Åsa!",
      });
      const text = latin1(bytes);
      expect(text.startsWith("%PDF-")).toBe(true);
      expect(text.endsWith("%%EOF\n")).toBe(true);
      // Template + exactly one incremental update.
      expect(text.match(/%%EOF/g)).toHaveLength(2);
      const info = await inspect(bytes);
      expect(info.size.width).toBeCloseTo(size.width, 1);
      expect(info.size.height).toBeCloseTo(size.height, 1);
      expect(info.layer).toContain(hexOf("1234", "bold"));
      expect(info.layer).toMatch(
        new RegExp(hexOf("Åsa", name === "nummerlapp" ? "regular" : "bold")),
      );
      if (name === "gavobevis") expect(info.layer).toContain(hexOf("God", "bold"));
      // No personal data in the document metadata.
      expect(info.title).not.toContain("Åsa");
    });
  }

  it("renders every supported character (full charset in one name)", async () => {
    const all = SUPPORTED_CHARS.replace(/ /g, "");
    for (const chunk of all.match(/.{1,60}/gu) ?? []) {
      const info = await inspect(renderPdf("startbevis", { name: chunk, bib: "1" }));
      expect(info.layer).toContain("Tj");
    }
  });

  it("supports Swedish and other Latin letters, typographic quotes and dashes", () => {
    for (const ch of "åäöÅÄÖéüøæßłŁšŠčČőűØÆ’”–—…€") expect(SUPPORTED_CHARS).toContain(ch);
    expect(unprintableChars("Åsa Öberg")).toEqual([]);
    expect(unprintableChars("Ab 王 🛋 王")).toEqual(["王", "🛋"]);
  });

  it("prints a '?' instead of crashing on a character it cannot draw", async () => {
    const info = await inspect(renderPdf("startbevis", { name: "A王B", bib: "1" }));
    expect(info.layer).toContain(hexOf("A?B", "bold"));
  });

  it("skips empty slots (no greeting on the gift certificate)", async () => {
    const info = await inspect(renderPdf("gavobevis", { name: "Erik", bib: "2", greeting: "" }));
    expect(info.layer.match(/Tj/g)).toHaveLength(2);
  });
});

describe("text layout in slots", () => {
  const allSlots = Object.entries(TEMPLATES).flatMap(([t, tpl]) =>
    Object.entries(tpl.slots).map(([k, s]) => [`${t}.${k}`, s as Slot] as const),
  );

  it("never overflows any slot, whatever the name", () => {
    for (const [label, slot] of allSlots) {
      for (const text of NAMES) {
        for (const line of layoutSlot(slot, text)) {
          expect(
            textWidth(line.text, slot.font, line.size),
            `${label}: ${text}`,
          ).toBeLessThanOrEqual(slot.maxWidth + 0.01);
          expect(line.size).toBeLessThanOrEqual(slot.size);
        }
      }
    }
  });

  it("uses the preferred size for short text", () => {
    const slot = TEMPLATES.startbevis.slots.name as Slot;
    expect(layoutSlot(slot, "Åsa Öberg")).toEqual([{ text: "Åsa Öberg", size: slot.size }]);
  });

  it("wraps long names onto two balanced lines in two-line slots", () => {
    const slot = TEMPLATES.startbevis.slots.name as Slot;
    const lines = layoutSlot(slot, NAMES[1] ?? "");
    expect(lines).toHaveLength(2);
    expect(lines.map((l) => l.text).join(" ")).toBe(NAMES[1]);
    expect(lines[0]?.size).toBeGreaterThanOrEqual(slot.minSize);
  });

  it("shrinks single-line slots instead of wrapping", () => {
    const slot = TEMPLATES.nummerlapp.slots.name as Slot;
    const long = "Anna-Karin Ödmark-Åkerström von Würtemberg Ljungqvist Ekblad-Östergren";
    expect(textWidth(long, slot.font, slot.size)).toBeGreaterThan(slot.maxWidth);
    const lines = layoutSlot(slot, long);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.size).toBeLessThan(slot.size);
  });
});

// ---------------------------------------------------------------- HTTP

const ORIGIN = "http://127.0.0.1:8787";
const SLUG = "mellandagsvilan-2026";
const fetchApp = (path: string, init?: RequestInit) =>
  exports.default.fetch(visitorRequest(`${ORIGIN}${path}`, init));

async function register(fields: Record<string, string>) {
  const html = await (await fetchApp(`/lopp/${SLUG}/anmalan`)).text();
  const token = /name="token" value="([^"]+)"/.exec(html)?.[1] ?? "";
  const res = await fetchApp(`/lopp/${SLUG}/anmalan`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGIN },
    body: new URLSearchParams({
      token,
      raceClass: "ultravila",
      style: "fristil",
      rightToName: "ja",
      ...fields,
    }).toString(),
  });
  const location = res.headers.get("Location") ?? "";
  const [path, query] = location.split("?");
  return { path: path ?? "", query: query ?? "", location };
}

describe("PDF downloads behind the private link", () => {
  beforeEach(async () => {
    await env.DB.prepare("UPDATE events SET ends_on = '2099-12-31' WHERE slug = ?1")
      .bind(SLUG)
      .run();
  });

  it("serves all three PDFs privately, with the participant's data", async () => {
    const { path, query } = await register({ displayName: "Åsa Öberg", greeting: "God jul!" });
    for (const [file, size] of [
      ["startbevis", A4],
      ["nummerlapp", A5_LANDSCAPE],
      ["gavobevis", A4],
    ] as const) {
      const res = await fetchApp(`${path}/${file}.pdf?${query}`);
      expect(res.status, file).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("application/pdf");
      expect(res.headers.get("Cache-Control")).toContain("no-store");
      expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
      expect(res.headers.get("Content-Disposition")).toBe(`inline; filename="${file}-1.pdf"`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      expect(res.headers.get("Content-Length")).toBe(String(bytes.byteLength));
      const info = await inspect(bytes);
      expect(info.size.width).toBeCloseTo(size.width, 1);
      expect(info.size.height).toBeCloseTo(size.height, 1);
      expect(info.layer).toContain(hexOf("1", "bold"));
      // Race class: bold on the certificate, regular on the bib, not on the gift certificate.
      const classFont = { startbevis: "bold", nummerlapp: "regular" }[file as string] as
        | FontKey
        | undefined;
      if (classFont) expect(info.layer).toContain(hexOf("Ultravila", classFont));
    }
  });

  it("links the PDFs from the confirmation page", async () => {
    const { location, path, query } = await register({ displayName: "Bertil" });
    const body = await (await fetchApp(location)).text();
    for (const file of ["startbevis", "nummerlapp", "gavobevis"]) {
      expect(body).toContain(`href="${path}/${file}.pdf?${query}"`);
    }
  });

  it("gives the same 404 for wrong tokens, other people's tokens and unknown files", async () => {
    const a = await register({ displayName: "Anna" });
    const b = await register({ displayName: "Bertil" });
    for (const p of [
      `${a.path}/startbevis.pdf?${b.query}`,
      `${a.path}/startbevis.pdf`,
      `${a.path}/startbevis.pdf?token=${"A".repeat(43)}`,
      `${a.path}/diplom.pdf?${a.query}`,
    ]) {
      const res = await fetchApp(p);
      expect(res.status, p).toBe(404);
      expect(res.headers.get("Content-Type")).toContain("text/html");
      expect(await res.text()).not.toContain("Anna");
    }
  });
});
