// Builds the PDF templates (startbevis A4, nummerlapp A5, gåvobevis A4, diplom A4) at BUILD time and writes
// src/pdf/templates.generated.ts. Each template holds the whole static design and the embedded
// Latin subset of Inter (OFL). At runtime, src/pdf/render.ts appends only the personal text as
// an incremental update: no PDF library and no font parsing per request (stage 3, option C).
//
// Usage: npm run pdf:templates   (output is deterministic, so CI can check it is up to date)
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { PDFDocument, PDFName, rgb, LineCapStyle } = require("pdf-lib");
const fontkit = require("@pdf-lib/fontkit");

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

// Deterministic output: pdf-lib adds a random suffix to font names.
let seed = 0x50ff;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const FIXED_DATE = new Date("2026-12-01T00:00:00Z");

const fontBytes = {
  regular: readFileSync(here("../fonts/Inter-Regular-latin.ttf")),
  bold: readFileSync(here("../fonts/Inter-Bold-latin.ttf")),
};
const fk = { regular: fontkit.create(fontBytes.regular), bold: fontkit.create(fontBytes.bold) };

// Every character both fonts can draw. The registration form only accepts these.
const CANDIDATES = [];
for (let cp = 0x20; cp <= 0x17f; cp++) if (cp < 0x7f || cp > 0x9f) CANDIDATES.push(cp);
for (const cp of [
  0x2013, 0x2014, 0x2018, 0x2019, 0x201a, 0x201c, 0x201d, 0x201e, 0x2022, 0x2026, 0x20ac,
]) {
  CANDIDATES.push(cp);
}
const SUPPORTED = CANDIDATES.filter(
  (cp) => fk.regular.hasGlyphForCodePoint(cp) && fk.bold.hasGlyphForCodePoint(cp),
)
  .map((cp) => String.fromCodePoint(cp))
  .join("");

function metrics(font) {
  const gid = {};
  const advance = {};
  for (const ch of SUPPORTED) {
    const g = font.glyphForCodePoint(ch.codePointAt(0));
    gid[ch] = g.id;
    advance[ch] = Math.round((g.advanceWidth * 1000) / font.unitsPerEm);
  }
  return { gid, advance };
}

// Palette (same as public/styles.css). Dark navy prints as near-black in black and white;
// light blue is decoration only, never the only carrier of information.
const NAVY = [0.043, 0.145, 0.271];
const LIGHT = [0.557, 0.792, 0.902];
const GREY = [0.29, 0.353, 0.42];
const WHITE = [1, 1, 1];
const c = (rgbArr) => rgb(...rgbArr);

const A4 = [595.28, 841.89];
const A5_LANDSCAPE = [595.28, 419.53];
const MARGIN = 50;

function drawText(
  page,
  fonts,
  text,
  { x, y, size, font = "regular", color = NAVY, align = "left" },
) {
  const f = fonts[font];
  const width = f.widthOfTextAtSize(text, size);
  const left = align === "center" ? x - width / 2 : align === "right" ? x - width : x;
  page.drawText(text, { x: left, y, size, font: f, color: c(color) });
}

function header(page, fonts, [w, h], right) {
  page.drawRectangle({ x: 0, y: h - 100, width: w, height: 100, color: c(NAVY) });
  page.drawRectangle({ x: 0, y: h - 106, width: w, height: 6, color: c(LIGHT) });
  drawText(page, fonts, "SOFFLOPPET", {
    x: MARGIN,
    y: h - 55,
    size: 26,
    font: "bold",
    color: WHITE,
  });
  drawText(page, fonts, "SVENSKA SOFFLOPPSFÖRBUNDET", {
    x: MARGIN,
    y: h - 75,
    size: 9,
    color: LIGHT,
  });
  drawText(page, fonts, right, {
    x: w - MARGIN,
    y: h - 55,
    size: 9,
    font: "bold",
    color: WHITE,
    align: "right",
  });
}

function label(page, fonts, text, x, y) {
  drawText(page, fonts, text.toUpperCase(), { x, y, size: 8.5, font: "bold", color: GREY });
}

function fictionFooter(page, fonts, [w], y = 36) {
  page.drawLine({
    start: { x: MARGIN, y: y + 16 },
    end: { x: w - MARGIN, y: y + 16 },
    thickness: 0.5,
    color: c(GREY),
  });
  drawText(
    page,
    fonts,
    "Soffloppet är ett fiktivt evenemang och ett skämt. Svenska Soffloppsförbundet finns inte på riktigt.",
    {
      x: w / 2,
      y,
      size: 7.5,
      color: GREY,
      align: "center",
    },
  );
}

function signature(page, fonts, x, y) {
  page.drawLine({ start: { x, y }, end: { x: x + 200, y }, thickness: 0.8, color: c(NAVY) });
  drawText(page, fonts, "Tävlingsledningen", { x, y: y - 13, size: 9, color: GREY });
}

function stamp(page, fonts, x, y) {
  page.drawCircle({ x, y, size: 46, borderColor: c(NAVY), borderWidth: 1.5 });
  page.drawCircle({ x, y, size: 40, borderColor: c(NAVY), borderWidth: 0.5 });
  drawText(page, fonts, "GODKÄND", { x, y: y + 2, size: 11, font: "bold", align: "center" });
  drawText(page, fonts, "I EFTERHAND", { x, y: y - 11, size: 6.5, align: "center", color: GREY });
}

const slot = (font, size, minSize, x, y, align, maxWidth, lines = 1, color = NAVY) => ({
  font,
  size,
  minSize,
  x,
  y,
  align,
  maxWidth,
  lines,
  color,
});

// The gift certificate's QR code: 105 pt square, left of the caption, below the race date.
// Plain white around it is the quiet zone (≥ 4 modules for any link length we produce).
const GIFT_QR = { x: MARGIN, y: 218, size: 105, color: NAVY };

// ---------------------------------------------------------------- designs
const DESIGNS = {
  startbevis: {
    pageSize: A4,
    filename: "startbevis",
    title: "Startbevis – Soffloppet",
    draw(page, fonts) {
      const [w] = A4;
      header(page, fonts, A4, "OFFICIELLT STARTBEVIS");
      drawText(page, fonts, "STARTBEVIS", { x: MARGIN, y: 655, size: 44, font: "bold" });
      label(page, fonts, "Deltagare", MARGIN, 545);
      page.drawRectangle({
        x: MARGIN,
        y: 245,
        width: 230,
        height: 175,
        borderColor: c(NAVY),
        borderWidth: 2,
      });
      label(page, fonts, "Startnummer", MARGIN + 14, 400);
      const fx = 320;
      label(page, fonts, "Klass", fx, 405);
      label(page, fonts, "Stil", fx, 360);
      label(page, fonts, "Distans", fx, 315);
      drawText(page, fonts, "0 meter", { x: fx, y: 297, size: 14, font: "bold" });
      label(page, fonts, "Underlag", fx, 270);
      drawText(page, fonts, "Valfri soffa", { x: fx, y: 252, size: 14, font: "bold" });
      drawText(page, fonts, "Härmed intygas att ovanstående deltagare är anmäld till loppet", {
        x: MARGIN,
        y: 200,
        size: 11,
      });
      drawText(page, fonts, "och inte förväntas prestera någonting alls.", {
        x: MARGIN,
        y: 185,
        size: 11,
      });
      signature(page, fonts, MARGIN, 120);
      stamp(page, fonts, w - MARGIN - 50, 135);
      fictionFooter(page, fonts, A4);
    },
    slots: {
      event: slot("bold", 20, 12, MARGIN, 618, "left", 495),
      date: slot("regular", 13, 9, MARGIN, 598, "left", 495),
      name: slot("bold", 40, 22, MARGIN, 505, "left", 495, 2),
      bib: slot("bold", 96, 36, MARGIN + 115, 285, "center", 200),
      raceClass: slot("bold", 14, 9, 320, 387, "left", 225),
      style: slot("bold", 14, 9, 320, 342, "left", 225),
    },
  },
  nummerlapp: {
    pageSize: A5_LANDSCAPE,
    filename: "nummerlapp",
    title: "Nummerlapp – Soffloppet",
    draw(page, fonts) {
      const [w, h] = A5_LANDSCAPE;
      page.drawRectangle({ x: 0, y: h - 62, width: w, height: 62, color: c(NAVY) });
      page.drawRectangle({ x: 0, y: h - 67, width: w, height: 5, color: c(LIGHT) });
      drawText(page, fonts, "SOFFLOPPET", {
        x: 36,
        y: h - 40,
        size: 20,
        font: "bold",
        color: WHITE,
      });
      for (const [x, y] of [
        [24, 24],
        [w - 24, 24],
        [24, h - 86],
        [w - 24, h - 86],
      ]) {
        page.drawCircle({ x, y, size: 6, borderColor: c(NAVY), borderWidth: 1 });
      }
      page.drawLine({
        start: { x: 36, y: 50 },
        end: { x: w - 36, y: 50 },
        thickness: 0.5,
        color: c(GREY),
        lineCap: LineCapStyle.Round,
      });
      drawText(
        page,
        fonts,
        "Bäres väl synlig när ingen tittar. Fiktivt evenemang, Svenska Soffloppsförbundet finns inte.",
        {
          x: w / 2,
          y: 34,
          size: 7.5,
          color: GREY,
          align: "center",
        },
      );
    },
    slots: {
      event: slot("bold", 14, 9, 595.28 - 36, 419.53 - 40, "right", 300, 1, WHITE),
      bib: slot("bold", 190, 60, 595.28 / 2, 135, "center", 520),
      name: slot("regular", 16, 9, 595.28 / 2, 98, "center", 500),
      classStyle: slot("regular", 11, 8, 595.28 / 2, 74, "center", 500, 1, GREY),
    },
  },
  gavobevis: {
    pageSize: A4,
    filename: "gavobevis",
    title: "Gåvobevis – Soffloppet",
    draw(page, fonts) {
      const [w] = A4;
      header(page, fonts, A4, "GÅVA");
      drawText(page, fonts, "GÅVOBEVIS", { x: MARGIN, y: 655, size: 44, font: "bold" });
      drawText(page, fonts, "En startplats i Soffloppet, helt utan ansträngning.", {
        x: MARGIN,
        y: 622,
        size: 15,
      });
      label(page, fonts, "Deltagare", MARGIN, 470);
      label(page, fonts, "Lopp", MARGIN, 380);
      page.drawRectangle({
        x: 345,
        y: 255,
        width: 200,
        height: 140,
        borderColor: c(NAVY),
        borderWidth: 2,
      });
      label(page, fonts, "Startnummer", 359, 377);
      // The QR code (private link) is drawn at runtime in the qr box; this is its caption.
      const tx = MARGIN + GIFT_QR.size + 18;
      label(page, fonts, "Din anmälan", tx, 310);
      for (const [i, line] of [
        "Skanna koden för att rapportera",
        "målgång och hämta nummerlapp",
        "och diplom.",
      ].entries()) {
        drawText(page, fonts, line, { x: tx, y: 294 - i * 13, size: 9.5 });
      }
      for (const [i, line] of [
        "Den som har koden kan se, ändra",
        "och radera anmälan.",
      ].entries()) {
        drawText(page, fonts, line, { x: tx, y: 246 - i * 11, size: 8, color: GREY });
      }
      drawText(page, fonts, "Mottagaren förbinder sig att vila enligt gällande reglemente.", {
        x: MARGIN,
        y: 177,
        size: 11,
      });
      drawText(page, fonts, "Gåvan kan inte bytas mot fysisk aktivitet.", {
        x: MARGIN,
        y: 162,
        size: 11,
      });
      signature(page, fonts, MARGIN, 120);
      stamp(page, fonts, w - MARGIN - 50, 135);
      fictionFooter(page, fonts, A4);
    },
    slots: {
      greeting: slot("bold", 26, 15, MARGIN, 555, "left", 495, 2),
      name: slot("bold", 32, 18, MARGIN, 435, "left", 495, 2),
      event: slot("bold", 16, 10, MARGIN, 362, "left", 280),
      date: slot("regular", 12, 8, MARGIN, 344, "left", 280),
      bib: slot("bold", 72, 30, 445, 290, "center", 175),
      // The private link as text under the QR code, for anyone who can't scan.
      link: slot("regular", 6.5, 4.5, MARGIN, 200, "left", 495, 1, GREY),
    },
    qr: GIFT_QR,
  },
  diplom: {
    pageSize: A4,
    filename: "diplom",
    title: "Diplom – Soffloppet",
    draw(page, fonts) {
      const [w] = A4;
      header(page, fonts, A4, "OFFICIELLT DIPLOM");
      drawText(page, fonts, "DIPLOM", { x: MARGIN, y: 655, size: 44, font: "bold" });
      label(page, fonts, "Härmed intygas att", MARGIN, 590);
      // Result facts: three columns, two rows. Values come from the runtime slots, except
      // distance, which is always the same.
      const cols = [MARGIN, 230, 410];
      page.drawLine({
        start: { x: MARGIN, y: 380 },
        end: { x: w - MARGIN, y: 380 },
        thickness: 0.5,
        color: c(LIGHT),
      });
      label(page, fonts, "Klass", cols[0], 355);
      label(page, fonts, "Stil", cols[1], 355);
      label(page, fonts, "Startnummer", cols[2], 355);
      label(page, fonts, "Sluttid", cols[0], 300);
      label(page, fonts, "Placering", cols[1], 300);
      label(page, fonts, "Distans", cols[2], 300);
      drawText(page, fonts, "0 meter", { x: cols[2], y: 282, size: 14, font: "bold" });
      page.drawLine({
        start: { x: MARGIN, y: 260 },
        end: { x: w - MARGIN, y: 260 },
        thickness: 0.5,
        color: c(LIGHT),
      });
      drawText(page, fonts, "Resultatet är självrapporterat och har inte kontrollerats av", {
        x: MARGIN,
        y: 200,
        size: 11,
      });
      drawText(page, fonts, "tävlingsledningen. Det orkar ingen.", {
        x: MARGIN,
        y: 185,
        size: 11,
      });
      signature(page, fonts, MARGIN, 120);
      stamp(page, fonts, w - MARGIN - 50, 135);
      fictionFooter(page, fonts, A4);
    },
    slots: {
      name: slot("bold", 40, 22, MARGIN, 545, "left", 495, 2),
      statement: slot("regular", 15, 10, MARGIN, 462, "left", 495),
      event: slot("bold", 24, 12, MARGIN, 432, "left", 495),
      date: slot("regular", 13, 9, MARGIN, 412, "left", 495),
      raceClass: slot("bold", 14, 9, MARGIN, 337, "left", 165),
      style: slot("bold", 14, 9, 230, 337, "left", 165),
      bib: slot("bold", 14, 9, 410, 337, "left", 135),
      time: slot("bold", 14, 9, MARGIN, 282, "left", 165),
      placing: slot("bold", 14, 9, 230, 282, "left", 165),
    },
  },
};

// ---------------------------------------------------------------- build
async function buildTemplate(design) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.registerFontkit(fontkit);
  doc.setTitle(design.title);
  doc.setAuthor("Svenska Soffloppsförbundet (fiktivt)");
  doc.setProducer("Soffloppet");
  doc.setCreator("Soffloppet");
  doc.setLanguage("sv-SE");
  doc.setCreationDate(FIXED_DATE);
  doc.setModificationDate(FIXED_DATE);
  // subset: false keeps the font's own glyph IDs, which the runtime writes directly.
  const fonts = {
    regular: await doc.embedFont(fontBytes.regular, { subset: false }),
    bold: await doc.embedFont(fontBytes.bold, { subset: false }),
  };
  // Register every supported glyph (widths + ToUnicode, so runtime text is copyable/searchable)
  // without drawing anything.
  fonts.regular.encodeText(SUPPORTED);
  fonts.bold.encodeText(SUPPORTED);
  const page = doc.addPage(design.pageSize);
  design.draw(page, fonts);
  // Make sure both fonts are in the page resources even if a design uses only one statically.
  page.setFont(fonts.regular);
  page.setFont(fonts.bold);

  const bytes = await doc.save({ useObjectStreams: false });
  const text = Buffer.from(bytes).toString("latin1");
  const startxref = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(text)[1]);
  const trailer = text.slice(startxref);
  const size = Number(/\/Size (\d+)/.exec(trailer)[1]);
  const rootRef = /\/Root (\d+ \d+ R)/.exec(trailer)[1];
  const infoRef = /\/Info (\d+ \d+ R)/.exec(trailer)?.[1] ?? null;
  const pageObject = page.ref.objectNumber;
  const pageDict = new RegExp(`\\n${pageObject} 0 obj\\n([\\s\\S]*?)\\nendobj`).exec(text)[1];
  const contents = /\/Contents (\d+ 0 R|\[[^\]]*\])/.exec(pageDict)[1];
  // The runtime counts characters as bytes when it appends the page dictionary again.
  if (!/^[\x20-\x7e\n\r\t]*$/.test(pageDict))
    throw new Error(`${design.filename}: page dictionary is not ASCII`);

  const fontDict = page.node.Resources().lookup(PDFName.of("Font"));
  const fontResources = {};
  for (const [name, ref] of fontDict.entries()) {
    for (const key of ["regular", "bold"]) {
      if (ref === fonts[key].ref) fontResources[key] = name.asString();
    }
  }
  if (!fontResources.regular || !fontResources.bold) throw new Error("font resources not found");

  return {
    base64: Buffer.from(bytes).toString("base64"),
    pageObject,
    pageDict,
    contents,
    size,
    startxref,
    rootRef,
    infoRef,
    fontResources,
    slots: design.slots,
    ...(design.qr ? { qr: design.qr } : {}),
    filename: design.filename,
  };
}

const templates = {};
for (const [name, design] of Object.entries(DESIGNS)) templates[name] = await buildTemplate(design);

const out = `// GENERATED by scripts/build-pdf-templates.mjs. Do not edit; run \`npm run pdf:templates\`.
// Inter (c) The Inter Project Authors, SIL Open Font License 1.1 (fonts/OFL.txt).
import type { FontKey, FontMetrics, PdfTemplate } from "./types";

export const SUPPORTED_CHARS: string = ${JSON.stringify(SUPPORTED)};

export const FONTS: Record<FontKey, FontMetrics> = ${JSON.stringify({ regular: metrics(fk.regular), bold: metrics(fk.bold) })};

export const TEMPLATES = ${JSON.stringify(templates, null, 1)} as const satisfies Record<string, PdfTemplate>;

export type TemplateName = keyof typeof TEMPLATES;
`;
writeFileSync(here("../src/pdf/templates.generated.ts"), out);
const sizes = Object.entries(templates).map(
  ([n, t]) => `${n} ${Math.round((t.base64.length * 3) / 4 / 1024)} KiB`,
);
console.log(
  `Wrote src/pdf/templates.generated.ts: ${sizes.join(", ")}; ${[...SUPPORTED].length} supported characters`,
);
