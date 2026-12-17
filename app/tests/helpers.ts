import { env } from "cloudflare:workers";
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

/** Runs the real seed file, the same one `npm run db:seed:local` uses. */
export async function runSeed(): Promise<void> {
  await env.DB.batch(splitSql(seedSql).map((s) => env.DB.prepare(s)));
}
