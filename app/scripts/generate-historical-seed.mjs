// Regenerates seed/historiska-lopp.sql from the owner's archive content.
// Usage: npm run seed:generate
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildHistoricalSeedSql } from "./historical-seed.ts";

const source = fileURLToPath(
  new URL("../../content/historiska-lopp/soffloppet.json", import.meta.url),
);
const target = fileURLToPath(new URL("../seed/historiska-lopp.sql", import.meta.url));

const entries = JSON.parse(readFileSync(source, "utf8"));
writeFileSync(target, buildHistoricalSeedSql(entries));
console.log(`Wrote ${entries.length} historical races to seed/historiska-lopp.sql`);
