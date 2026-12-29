import { env, exports } from "cloudflare:workers";
import jsQR from "jsqr";
import { beforeEach, describe, expect, it } from "vitest";
import { qrMatrix } from "../src/pdf/qr";
import { qrOps } from "../src/pdf/render";
import { FONTS, TEMPLATES } from "../src/pdf/templates.generated";
import { visitorRequest } from "./helpers";

const ORIGIN = "http://127.0.0.1:8787";
const SLUG = "mellandagsvilan-2026";

/** Decodes a module matrix like a scanner would: 4 px per module, 4-module quiet zone. */
function decodeMatrix(matrix: boolean[][]): string | null {
  const scale = 4;
  const n = matrix.length + 8;
  const size = n * scale;
  const rgba = new Uint8ClampedArray(size * size * 4).fill(255);
  matrix.forEach((row, i) => {
    row.forEach((dark, j) => {
      if (!dark) return;
      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          const p = (((i + 4) * scale + y) * size + (j + 4) * scale + x) * 4;
          rgba.set([0, 0, 0, 255], p);
        }
      }
    });
  });
  return jsQR(rgba, size, size)?.data ?? null;
}

/**
 * Rasterises the `re` rectangles of a content stream (PDF points, 4 px per point) and decodes
 * the QR code from the pixels. Checks the drawing itself, not only the matrix.
 */
function decodeRects(stream: string): string | null {
  const rects = [...stream.matchAll(/^([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) re$/gm)].map((m) =>
    m.slice(1, 5).map(Number),
  ) as [number, number, number, number][];
  if (rects.length === 0) return null;
  const left = Math.min(...rects.map((r) => r[0])) - 20;
  const bottom = Math.min(...rects.map((r) => r[1])) - 20;
  const right = Math.max(...rects.map((r) => r[0] + r[2])) + 20;
  const top = Math.max(...rects.map((r) => r[1] + r[3])) + 20;
  const k = 4;
  const w = Math.ceil((right - left) * k);
  const h = Math.ceil((top - bottom) * k);
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  for (const [x, y, rw, rh] of rects) {
    const x0 = Math.round((x - left) * k);
    const x1 = Math.round((x + rw - left) * k);
    const y0 = Math.round((top - (y + rh)) * k);
    const y1 = Math.round((top - y) * k);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) rgba.set([0, 0, 0, 255], (py * w + px) * 4);
    }
  }
  return jsQR(rgba, w, h)?.data ?? null;
}

const latin1 = (bytes: ArrayBuffer) => {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return s;
};
/** What the renderer appended after the template (the incremental update). */
const appended = (pdf: string) => pdf.slice(pdf.indexOf("%%EOF") + 5);
const hexOf = (text: string) =>
  [...text].map((ch) => (FONTS.regular.gid[ch] ?? 0).toString(16).padStart(4, "0")).join("");

const fetchApp = (path: string, init?: RequestInit) =>
  exports.default.fetch(visitorRequest(`${ORIGIN}${path}`, init));

async function register() {
  const form = await (await fetchApp(`/lopp/${SLUG}/anmalan`)).text();
  const token = /name="token" value="([^"]+)"/.exec(form)?.[1] ?? "";
  const res = await fetchApp(`/lopp/${SLUG}/anmalan`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGIN },
    body: new URLSearchParams({
      token,
      displayName: "Erik Ärlig",
      raceClass: "soffelit",
      rightToName: "ja",
    }).toString(),
  });
  const location = res.headers.get("Location") ?? "";
  const publicId = location.split("?")[0]?.split("/").pop() ?? "";
  return { publicId, token, link: `${ORIGIN}${location}` };
}

describe("QR code", () => {
  const link = (origin: string) =>
    `${origin}/anmalan/Ab3dE6gH9jK2mN5p?token=${"x7Yq-Z_".repeat(6)}k`;

  it("encodes private links of every realistic length so that they decode exactly", () => {
    for (const origin of [
      "http://127.0.0.1:8787",
      "https://soffloppet.se",
      "https://soffloppet-app-staging.ett-langre-underdomannamn.workers.dev",
    ]) {
      const text = link(origin);
      const matrix = qrMatrix(text);
      expect(matrix.length).toBeLessThanOrEqual(49); // version 8 at most
      expect(decodeMatrix(matrix)).toBe(text);
    }
  });

  it("encodes every supported version (1–10) so that an independent decoder reads it", () => {
    // Longest byte-mode payload per version at level M; one byte more needs the next version.
    const capacity = [14, 26, 42, 62, 84, 106, 122, 152, 180, 213];
    const chars = "abcXYZ019-_.~:/?=&%+ ";
    let seed = 7;
    const random = (n: number) =>
      Array.from({ length: n }, () => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return chars[seed % chars.length];
      }).join("");
    capacity.forEach((max, i) => {
      const version = i + 1;
      for (const len of [max, Math.max(1, max - 5)]) {
        const text = random(len);
        const matrix = qrMatrix(text);
        expect(matrix.length, `version for ${len} bytes`).toBe(version * 4 + 17);
        expect(decodeMatrix(matrix), `v${version}, ${len} bytes`).toBe(text);
      }
      if (version < 10) expect(qrMatrix(random(max + 1)).length).toBe((version + 1) * 4 + 17);
    });
    expect(() => qrMatrix("x".repeat(214))).toThrow();
  });

  it("draws the modules as rectangles that decode from pixels", () => {
    const box = TEMPLATES.gavobevis.qr;
    const text = link("https://soffloppet.se");
    expect(decodeRects(qrOps(box, text))).toBe(text);
  });

  it("refuses non-ASCII text instead of encoding it ambiguously", () => {
    expect(() => qrMatrix("https://soffloppet.se/å")).toThrow();
  });
});

describe("private link on the gift certificate", () => {
  beforeEach(async () => {
    await env.DB.prepare("UPDATE events SET ends_on = '2099-12-31' WHERE slug = ?1")
      .bind(SLUG)
      .run();
  });

  it("carries the private link as a scannable QR code and as text", async () => {
    const { publicId, token, link } = await register();
    expect(link).toBe(`${ORIGIN}/anmalan/${publicId}?token=${token}`);
    const res = await fetchApp(`/anmalan/${publicId}/gavobevis.pdf?token=${token}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const layer = appended(latin1(await res.arrayBuffer()));
    expect(decodeRects(layer)).toBe(link);
    expect(layer).toContain(hexOf(link));
  });

  it("keeps the link off the start certificate, the bib and the diploma", async () => {
    const { publicId, token } = await register();
    await env.DB.prepare(
      "UPDATE events SET ends_on = '2000-01-02', starts_on = '2000-01-01' WHERE slug = ?1",
    )
      .bind(SLUG)
      .run();
    for (const file of ["startbevis", "nummerlapp", "diplom"]) {
      const res = await fetchApp(`/anmalan/${publicId}/${file}.pdf?token=${token}`);
      expect(res.status, file).toBe(200);
      const layer = appended(latin1(await res.arrayBuffer()));
      expect(layer, file).not.toMatch(/ re$/m);
      expect(layer, file).not.toContain(hexOf(token));
    }
  });

  it("explains on the private page that the gift certificate holds the link", async () => {
    const { publicId, token } = await register();
    const html = await (await fetchApp(`/anmalan/${publicId}?token=${token}`)).text();
    expect(html).toContain("Gåvobeviset har en QR-kod med den privata länken");
  });
});
