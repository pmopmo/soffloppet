import { env } from "cloudflare:workers";
import historicalSql from "../seed/historiska-lopp.sql?raw";
import seedSql from "../seed/mellandagsvilan-2026.sql?raw";
import springSql from "../seed/varsloheten-2027.sql?raw";

/** Splits a simple SQL file (no ';' inside literals) into statements, dropping comments. */
export function splitSql(sql: string): string[] {
  return sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Runs the real seed files, the same ones `npm run db:seed:local` uses. */
export async function runSeed(): Promise<void> {
  for (const file of [seedSql, springSql, historicalSql]) {
    await env.DB.batch(splitSql(file).map((s) => env.DB.prepare(s)));
  }
}

/**
 * A request as Cloudflare would deliver it, from a random visitor IP (documentation range
 * 2001:db8::/32). The local rate limiter is real (Miniflare simulates the binding), so
 * tests that are not about rate limiting must not all look like one visitor.
 */
export function visitorRequest(url: string, init: RequestInit = {}, ip = randomIp()): Request {
  const headers = new Headers(init.headers);
  if (!headers.has("CF-Connecting-IP")) headers.set("CF-Connecting-IP", ip);
  return new Request(url, { redirect: "manual", ...init, headers });
}

export const randomIp = () =>
  `2001:db8:${Array.from(crypto.getRandomValues(new Uint16Array(6)), (n) => n.toString(16)).join(":")}`;
