// Local check of the real runtime renderer: writes sample PDFs to dist/pdf-samples/, validates
// them with poppler (pdfinfo, pdftotext) and renders PNG previews with Ghostscript when those
// tools are installed, and measures CPU per PDF. Not part of CI.
// Usage: npm run pdf:samples
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import jsQR from "jsqr";
import { renderPdf, type TemplateName } from "../src/pdf/render";

const out = new URL("../dist/pdf-samples/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const base = {
  event: "Mellandagsvilan 2026",
  date: "26–31 december 2026",
  raceClass: "Soffelit",
  style: "Klassisk stil",
  classStyle: "Soffelit · Klassisk stil",
};
// A private link of real length: 16-character public ID, 43-character token.
const giftLink = (origin: string) => {
  const link = `${origin}/anmalan/Ab3dE6gH9jK2mN5p?token=${"x7Yq-Z_".repeat(6)}k`;
  return { qr: link, link };
};

const samples: [string, TemplateName, Record<string, string>][] = [
  ["startbevis", "startbevis", { ...base, name: "Åsa Öberg", bib: "7" }],
  [
    "startbevis-langt-namn",
    "startbevis",
    {
      ...base,
      name: "Anna-Karin Ödmark-Åkerström von Würtemberg Ljungqvist Ek",
      bib: "1234",
      raceClass: "Sofflocket Extreme",
      style: "Bestäms på tävlingsdagen",
    },
  ],
  ["startbevis-ett-langt-ord", "startbevis", { ...base, name: "Å".repeat(60), bib: "99999" }],
  ["nummerlapp", "nummerlapp", { ...base, name: "Åsa Öberg", bib: "1234" }],
  [
    "nummerlapp-langt-namn",
    "nummerlapp",
    {
      ...base,
      name: "Anna-Karin Ödmark-Åkerström von Würtemberg Ljungqvist Ek",
      bib: "12345",
    },
  ],
  [
    "gavobevis",
    "gavobevis",
    {
      ...base,
      name: "Erik Ärlig",
      bib: "42",
      greeting: "God jul, Erik! Vila gott. Från Anna",
      ...giftLink("https://soffloppet.se"),
    },
  ],
  [
    "gavobevis-utan-halsning-staging",
    "gavobevis",
    {
      ...base,
      name: "Łucja Šťastná",
      bib: "43",
      ...giftLink("https://soffloppet-app-staging.ett-langre-underdomannamn.workers.dev"),
    },
  ],
  [
    "diplom",
    "diplom",
    {
      ...base,
      name: "Åsa Öberg",
      bib: "7",
      statement: "har fullföljt",
      time: "3 tim 15 min",
      placing: "Delad förstaplats",
    },
  ],
  [
    "diplom-pagaende-langt-namn",
    "diplom",
    {
      ...base,
      name: "Anna-Karin Ödmark-Åkerström von Würtemberg Ljungqvist Ek",
      bib: "12345",
      raceClass: "Sofflocket Extreme",
      style: "Bestäms på tävlingsdagen",
      statement: "befinner sig fortfarande i",
      time: "Pågående",
      placing: "Ej fastställd",
    },
  ],
];

const has = (tool: string) => {
  try {
    execFileSync("sh", ["-c", `command -v ${tool}`], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};
const poppler = has("pdfinfo") && has("pdftotext");
const gs = has("gs");

for (const [file, template, values] of samples) {
  const bytes = renderPdf(template, values);
  const path = `${out}${file}.pdf`;
  writeFileSync(path, bytes);
  let report = `${file}.pdf ${(bytes.length / 1024).toFixed(0)} KiB`;
  if (poppler) {
    const info = execFileSync("pdfinfo", [path], { encoding: "utf8" });
    report += ` · ${/Page size:\s+(.*)/.exec(info)?.[1]}`;
    const text = execFileSync("pdftotext", ["-layout", path, "-"], { encoding: "utf8" });
    const missing = Object.entries(values)
      .filter(([k]) => k in { name: 1, bib: 1, greeting: 1 })
      .filter(([, v]) => !text.replace(/\s+/g, " ").includes(v.split(" ")[0] ?? ""));
    report += missing.length
      ? ` · TEXT MISSING: ${missing.map(([k]) => k).join(",")}`
      : " · text ok";
  }
  if (gs) {
    execFileSync("gs", [
      "-q",
      "-dSAFER",
      "-dBATCH",
      "-dNOPAUSE",
      "-sDEVICE=png16m",
      "-r80",
      "-dTextAlphaBits=4",
      "-dGraphicsAlphaBits=4",
      `-sOutputFile=${out}${file}.png`,
      path,
    ]);
  }
  if (gs && values.qr) report += ` · ${decodeQrFromRender(path, values.qr)}`;
  console.log(report);
}

/**
 * Renders the page at a phone-camera-like resolution (150 dpi) and decodes the QR code from
 * the pixels, as a scanner would. Proves the printed code leads to exactly the private link.
 */
function decodeQrFromRender(pdfPath: string, expected: string): string {
  const pgm = `${pdfPath}.pgm`;
  execFileSync("gs", [
    "-q",
    "-dSAFER",
    "-dBATCH",
    "-dNOPAUSE",
    "-sDEVICE=pgmraw",
    `-r${process.env.QR_DPI ?? "150"}`,
    `-sOutputFile=${pgm}`,
    pdfPath,
  ]);
  const buf = readFileSync(pgm);
  // Binary PGM: "P5", width, height, max, separated by whitespace or "#" comment lines,
  // then one byte per pixel.
  const head = buf.subarray(0, 200).toString("latin1");
  const header = /^P5(?:\s+(?:#[^\n]*)?)*?(\d+)\s+(\d+)\s+(\d+)\s/.exec(head);
  if (!header) return "QR: unreadable render";
  const w = Number(header[1]);
  const h = Number(header[2]);
  const gray = buf.subarray(header[0].length);
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = gray[i] ?? 255;
    rgba.set([v, v, v, 255], i * 4);
  }
  const found = jsQR(rgba, w, h);
  if (!found) return "QR NOT FOUND";
  return found.data === expected
    ? `QR ok (version ${found.version}, ${expected.length} chars)`
    : `QR WRONG: ${found.data}`;
}

// CPU per PDF (Node runs the same V8 engine as Workers). The gift certificate also encodes
// and draws the QR code, so it is the most expensive one.
for (const template of ["startbevis", "gavobevis"] as const) {
  const times: number[] = [];
  for (let i = 0; i < 200; i++) {
    const t = process.cpuUsage();
    renderPdf(template, {
      ...base,
      name: `Deltagare ${i}`,
      bib: String(i),
      ...giftLink(`https://soffloppet.se/${i}`),
    });
    const d = process.cpuUsage(t);
    times.push((d.user + d.system) / 1000);
  }
  times.sort((a, b) => a - b);
  console.log(
    `CPU per ${template}: first ${times.at(-1)?.toFixed(2)} ms (max), median ${times[100]?.toFixed(3)} ms`,
  );
}
console.log(
  `Samples in ${out}${poppler ? "" : " (install poppler-utils to validate)"}${gs ? "" : " (install ghostscript for PNG previews)"}`,
);
