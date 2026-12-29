// Shared shapes between the build-time template builder (scripts/build-pdf-templates.mjs)
// and the runtime renderer (render.ts).

export type FontKey = "regular" | "bold";
export type Align = "left" | "center" | "right";

/** Glyph IDs and advance widths (1/1000 em) for every supported character. */
export interface FontMetrics {
  gid: Record<string, number>;
  advance: Record<string, number>;
}

/** A place on the page where runtime text goes. */
export interface Slot {
  font: FontKey;
  /** Preferred font size in points. */
  size: number;
  /** Shrink no further than this before wrapping (if lines = 2). */
  minSize: number;
  x: number;
  y: number;
  align: Align;
  maxWidth: number;
  lines: 1 | 2;
  color: [number, number, number];
}

/** A square area where the runtime draws a QR code (quiet zone must be left free around it). */
export interface QrBox {
  x: number;
  /** Bottom edge, in PDF coordinates. */
  y: number;
  size: number;
  color: [number, number, number];
}

export interface PdfTemplate {
  /** The template PDF (design + embedded fonts), base64. */
  base64: string;
  /** What the incremental update needs to know about the template. */
  pageObject: number;
  pageDict: string;
  contents: string;
  size: number;
  startxref: number;
  rootRef: string;
  infoRef: string | null;
  fontResources: Record<FontKey, string>;
  slots: Record<string, Slot>;
  /** Present when the design has a QR code; drawn from the `qr` value. */
  qr?: QrBox;
  filename: string;
}
