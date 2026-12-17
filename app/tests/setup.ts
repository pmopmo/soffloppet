import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach } from "vitest";
import { runSeed } from "./helpers";

// Apply the real migrations once per test file...
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);

// ...and start every test from the freshly seeded state, so tests are independent.
beforeEach(async () => {
  await env.DB.batch(
    [
      "results",
      "registrations",
      "participants",
      "bib_counters",
      "race_classes",
      "events",
      "images",
    ].map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
  );
  await runSeed();
});
