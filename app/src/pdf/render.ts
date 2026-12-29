// Runtime PDF rendering (stage 3, option C): take a prebuilt template and append the personal
// text as a PDF incremental update. Pure string/byte work: no PDF library, no font parsing.
// Measured ≈0.03 ms warm per PDF, far below Workers Free's 10 ms CPU limit.
//
// The incremental update adds two objects after the template's %%EOF:
//   1. a new content stream with the text (glyph IDs of the template's embedded font, Identity-H)
//   2. a new version of the page object whose /Contents also lists that stream
// plus an xref section and a trailer with /Prev pointing at the template's xref.

import { qrMatrix } from "./qr";
import { FONTS, SUPPORTED_CHARS, TEMPLATES, type TemplateName } from "./templates.generated";
import type { FontKey, PdfTemplate, QrBox, Slot } from "./types";

export type { TemplateName };
export { SUPPORTED_CHARS };

const LINE_HEIGHT = 1.15;
const FALLBACK = "?";

const templateBytes = new Map<TemplateName, Uint8Array>();
function bytesOf(name: TemplateName): Uint8Array {
  let bytes = templateBytes.get(name);
  if (!bytes) {
    const bin = atob(TEMPLATES[name].base64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    templateBytes.set(name, bytes);
  }
  return bytes;
}

/** Characters the font cannot draw become '?'. The form rejects them anyway. */
function printable(text: string): string {
  return [...text.normalize("NFC")]
    .map((ch) => (FONTS.regular.gid[ch] === undefined ? FALLBACK : ch))
    .join("");
}

/** Width of text in points at the given size. */
export function textWidth(text: string, font: FontKey, size: number): number {
  const { advance } = FONTS[font];
  let units = 0;
  for (const ch of text) units += advance[ch] ?? advance[FALLBACK] ?? 500;
  return (units * size) / 1000;
}

export interface Line {
  text: string;
  size: number;
}

/**
 * Fits text into a slot: preferred size if it fits; otherwise shrink. If shrinking would go
 * below minSize and the slot allows two lines, wrap at the space that best balances the lines.
 * The result never overflows maxWidth.
 */
export function layoutSlot(slot: Slot, text: string): Line[] {
  const fitSize = (t: string) =>
    Math.min(slot.size, (slot.maxWidth * slot.size) / textWidth(t, slot.font, slot.size));
  const single = fitSize(text);
  if (single >= slot.minSize || slot.lines === 1 || !text.includes(" ")) {
    return [{ text, size: floor2(single) }];
  }
  let best: [string, string] | null = null;
  let bestWidth = Number.POSITIVE_INFINITY;
  for (let i = text.indexOf(" "); i !== -1; i = text.indexOf(" ", i + 1)) {
    const a = text.slice(0, i).trimEnd();
    const b = text.slice(i + 1).trimStart();
    const widest = Math.max(textWidth(a, slot.font, slot.size), textWidth(b, slot.font, slot.size));
    if (a && b && widest < bestWidth) {
      bestWidth = widest;
      best = [a, b];
    }
  }
  if (!best) return [{ text, size: floor2(single) }];
  const size = Math.max(single, Math.min(fitSize(best[0]), fitSize(best[1])));
  return size > single
    ? best.map((t) => ({ text: t, size: floor2(size) }))
    : [{ text, size: floor2(single) }];
}

const floor2 = (n: number) => Math.floor(n * 100) / 100;
const num = (n: number) => Number(n.toFixed(2)).toString();

function encode(text: string, font: FontKey): string {
  const { gid } = FONTS[font];
  let hex = "";
  for (const ch of text) hex += (gid[ch] ?? gid[FALLBACK] ?? 0).toString(16).padStart(4, "0");
  return hex;
}

function textLayer(
  template: PdfTemplate,
  values: Record<string, string | null | undefined>,
): string {
  const ops: string[] = ["q"];
  for (const [key, slot] of Object.entries(template.slots) as [string, Slot][]) {
    const raw = values[key];
    if (!raw?.trim()) continue;
    const lines = layoutSlot(slot, printable(raw.trim()));
    const [r, g, b] = slot.color;
    lines.forEach((line, i) => {
      const width = textWidth(line.text, slot.font, line.size);
      const x =
        slot.align === "center"
          ? slot.x - width / 2
          : slot.align === "right"
            ? slot.x - width
            : slot.x;
      const y = slot.y - i * line.size * LINE_HEIGHT;
      ops.push(
        `BT ${template.fontResources[slot.font]} ${num(line.size)} Tf ${num(r)} ${num(g)} ${num(b)} rg ${num(x)} ${num(y)} Td <${encode(line.text, slot.font)}> Tj ET`,
      );
    });
  }
  ops.push("Q");
  const qrText = values.qr?.trim();
  if (template.qr && qrText) ops.push(qrOps(template.qr, qrText));
  return ops.join("\n");
}

/** The QR code as filled rectangles, one per horizontal run of dark modules. */
export function qrOps(box: QrBox, text: string): string {
  const matrix = qrMatrix(text);
  const m = box.size / matrix.length;
  // Edges are rounded once and sizes taken as differences, so neighbours meet exactly.
  const xEdge = (k: number) => Math.round((box.x + k * m) * 100) / 100;
  const yEdge = (k: number) => Math.round((box.y + box.size - k * m) * 100) / 100;
  const [r, g, b] = box.color;
  const rects: string[] = [];
  matrix.forEach((row, i) => {
    for (let j = 0; j < row.length; j++) {
      if (!row[j]) continue;
      let end = j;
      while (row[end + 1]) end++;
      const x = xEdge(j);
      const y = yEdge(i + 1);
      rects.push(`${num(x)} ${num(y)} ${num(xEdge(end + 1) - x)} ${num(yEdge(i) - y)} re`);
      j = end;
    }
  });
  return `q ${num(r)} ${num(g)} ${num(b)} rg\n${rects.join("\n")}\nf Q`;
}

/** Renders a template with the given slot values. Unknown keys are ignored, empty slots skipped. */
export function renderPdf(
  name: TemplateName,
  values: Record<string, string | null | undefined>,
): Uint8Array {
  const template: PdfTemplate = TEMPLATES[name];
  const base = bytesOf(name);
  const content = textLayer(template, values); // ASCII only (hex glyph IDs), so length = bytes
  const streamObject = template.size;

  const chunks: string[] = [];
  const offsets = new Map<number, number>();
  let offset = base.length;
  const addObject = (n: number, body: string) => {
    const s = `\n${n} 0 obj\n${body}\nendobj\n`;
    offsets.set(n, offset + 1);
    offset += s.length;
    chunks.push(s);
  };

  addObject(streamObject, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  const inner = template.contents.startsWith("[")
    ? template.contents.slice(1, -1).trim()
    : template.contents;
  addObject(
    template.pageObject,
    template.pageDict.replace(
      `/Contents ${template.contents}`,
      `/Contents [${inner} ${streamObject} 0 R]`,
    ),
  );

  const entry = (n: number) => `${String(offsets.get(n)).padStart(10, "0")} 00000 n \n`;
  const info = template.infoRef ? ` /Info ${template.infoRef}` : "";
  chunks.push(
    `xref\n${template.pageObject} 1\n${entry(template.pageObject)}${streamObject} 1\n${entry(streamObject)}` +
      `trailer\n<< /Size ${streamObject + 1} /Root ${template.rootRef}${info} /Prev ${template.startxref} >>\n` +
      `startxref\n${offset}\n%%EOF\n`,
  );

  // Offsets above count string length as bytes: everything appended is ASCII (hex glyph IDs, and
  // a page dictionary that the template builder verifies is ASCII).
  const tail = new TextEncoder().encode(chunks.join(""));
  const out = new Uint8Array(base.length + tail.length);
  out.set(base, 0);
  out.set(tail, base.length);
  return out;
}

const SUPPORTED = new Set(SUPPORTED_CHARS);

/** Characters in the text that cannot be printed on the PDFs (empty when all are fine). */
export function unprintableChars(text: string): string[] {
  return [...new Set([...text.normalize("NFC")].filter((ch) => !SUPPORTED.has(ch)))];
}
