// Pre-deploy check for the owner: reads wrangler.jsonc and stops a deploy that would go out
// half configured. Local only: it reads files and git, and touches nothing on Cloudflare.
// Usage: npm run preflight -- staging   |   npm run preflight -- production
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const envName = process.argv[2];
if (envName !== "staging" && envName !== "production") {
  console.error("Usage: npm run preflight -- staging|production");
  process.exit(2);
}

/** Removes // and /* *\/ comments outside strings, so JSON.parse can read wrangler.jsonc. */
function stripJsonc(text) {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j;
    } else if (ch === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (ch === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i + 2) + 1;
    } else {
      out += ch;
    }
  }
  return out.replace(/,(\s*[}\]])/g, "$1");
}

const configPath = fileURLToPath(new URL("../wrangler.jsonc", import.meta.url));
const config = JSON.parse(stripJsonc(readFileSync(configPath, "utf8")));
const env = config.env?.[envName] ?? {};
const errors = [];
const warnings = [];
const ok = [];
const check = (cond, good, bad, list = errors) => (cond ? ok.push(good) : list.push(bad));

const db = (env.d1_databases ?? []).find((d) => d.binding === "DB");
check(
  db && /^[0-9a-f-]{36}$/.test(db.database_id) && !/^[0-]+$/.test(db.database_id),
  `D1 database_id set (${db?.database_name})`,
  `D1 database_id for ${envName} is still the placeholder: run \`npx wrangler d1 create ${db?.database_name}\` and paste the ID (DEPLOY.md §1)`,
);
const email = env.vars?.CONTACT_EMAIL ?? "";
check(
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
  `CONTACT_EMAIL = ${email}`,
  `CONTACT_EMAIL is not set for ${envName} (spec §5: deletion contact on /integritet)`,
  envName === "production" ? errors : warnings,
);
const days = Number(env.vars?.RETENTION_DAYS);
check(
  Number.isInteger(days) && days >= 1,
  `RETENTION_DAYS = ${days}`,
  "RETENTION_DAYS must be a whole number ≥ 1",
);
check(
  (env.triggers?.crons ?? []).length > 0,
  `retention cron: ${env.triggers?.crons?.join(", ")}`,
  "No cron trigger: expired registrations would never be deleted",
);
check(
  env.observability?.logs?.invocation_logs === false,
  "invocation logs off (no private tokens in logs)",
  "observability.logs.invocation_logs must be false: request URLs carry private tokens",
);
const limiters = (env.ratelimits ?? []).map((r) => r.name).sort();
check(
  limiters.join() === "PRIVATE_LIMITER,REGISTER_LIMITER",
  "rate limiters configured",
  "Rate limiters missing (allowed, the app runs without them, but say so on purpose)",
  warnings,
);
if (envName === "production") {
  check(
    env.workers_dev === false,
    "no workers.dev URL for production",
    "production should have workers_dev: false",
  );
  const hosts = (env.routes ?? []).map((r) => r.pattern);
  if (hosts.length === 0) {
    warnings.push(
      "No routes: this deploy is not reachable on soffloppet.se yet. That's right before the cut-over; uncomment routes in env.production for it (DEPLOY.md §3).",
    );
  } else {
    check(
      hosts.includes("soffloppet.se") && hosts.includes("www.soffloppet.se"),
      `routes: ${hosts.join(", ")}`,
      "routes should list both soffloppet.se and www.soffloppet.se",
      warnings,
    );
  }
} else {
  check(
    env.workers_dev === true,
    "staging on workers.dev",
    "staging needs workers_dev: true to be reachable",
    warnings,
  );
}

// The code that goes out should be what's committed (and therefore what CI checked).
try {
  const dirty = execFileSync("git", ["status", "--porcelain", "--", "."], {
    encoding: "utf8",
  }).trim();
  check(
    !dirty,
    "git working tree clean",
    "Uncommitted changes in app/: commit first, so the deploy matches git",
    warnings,
  );
} catch {
  warnings.push("Could not run git status");
}

console.log(`Preflight for ${envName}`);
for (const line of ok) console.log(`  ok    ${line}`);
for (const line of warnings) console.log(`  WARN  ${line}`);
for (const line of errors) console.log(`  FAIL  ${line}`);
console.log(
  errors.length
    ? `\n${errors.length} problem(s): fix them before \`wrangler deploy --env ${envName}\`.`
    : `\nNo blocking problems. Also run \`npm run check\` and \`npm run e2e\` before deploying.`,
);
process.exit(errors.length ? 1 : 0);
