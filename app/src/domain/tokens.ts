// Random identifiers and the private access token (spec §5).
// The access token is a bearer credential: 256 random bits, base64url, only its SHA-256 is stored.

const TOKEN_BYTES = 32; // 256 bits (spec requires at least 128)
const PUBLIC_ID_BYTES = 12; // 96 bits: not secret, but hard to enumerate

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const PUBLIC_ID_PATTERN = /^[A-Za-z0-9_-]{16}$/;

function base64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomBase64url(byteLength: number): string {
  return base64url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

export const generateAccessToken = (): string => randomBase64url(TOKEN_BYTES);
export const generatePublicId = (): string => randomBase64url(PUBLIC_ID_BYTES);
export const generateId = (prefix: string): string => `${prefix}_${crypto.randomUUID()}`;

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time comparison of two equal-length hex digests. */
export function digestsEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  if (x.byteLength !== y.byteLength) return false;
  return crypto.subtle.timingSafeEqual(x, y);
}
