// Regenerates seed/historiska-lopp.sql from the owner's archive content.
// Usage: npm run seed:generate
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildHistoricalSeedSql } from "./historical-seed.ts";

const content = (name) =>
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../../content/historiska-lopp/${name}`, import.meta.url)),
      "utf8",
    ),
  );
const target = fileURLToPath(new URL("../seed/historiska-lopp.sql", import.meta.url));

const entries = content("soffloppet.json");
writeFileSync(target, buildHistoricalSeedSql(entries, content("bildbeskrivningar.json")));
console.log(`Wrote ${entries.length} historical races to seed/historiska-lopp.sql`);
