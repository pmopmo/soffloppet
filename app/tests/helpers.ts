import { env } from "cloudflare:workers";
import historicalSql from "../seed/historiska-lopp.sql?raw";
import seedSql from "../seed/mellandagsvilan-2026.sql?raw";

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
  for (const file of [seedSql, historicalSql]) {
    await env.DB.batch(splitSql(file).map((s) => env.DB.prepare(s)));
  }
}
