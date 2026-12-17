#!/usr/bin/env bash
# Backup + restore drill against the LOCAL D1 database (spec §10, §12: "D1 can be restored
# from a tested backup"). Exports the local database, restores the dump into a brand-new,
# empty local database in a temporary directory, exports that again and checks that the two
# dumps are identical. The dev database itself is only read, never changed.
#
# The same commands work against the real database with the remote flag instead of --local;
# see DEPLOY.md ("Backup and restore"). Usage: npm run db:restore-drill
set -euo pipefail
cd "$(dirname "$0")/.."

export WRANGLER_HIDE_BANNER=true
stamp=$(date -u +%Y%m%dT%H%M%SZ)
# Inside .wrangler/ (git-ignored, next to the dev state); removed when the drill ends.
work=".wrangler/restore-drill-$stamp"
trap 'rm -rf "$work"' EXIT
mkdir -p backups "$work"

backup="backups/local-$stamp.sql"
npx wrangler d1 export DB --local --output "$backup" >/dev/null
echo "1. Exported local database to $backup ($(wc -c <"$backup") bytes)"

# Restore into an empty database: no migrations applied first, because the dump already
# contains the schema and the d1_migrations table.
npx wrangler d1 execute DB --local --persist-to "$work" --file "$backup" --yes >/dev/null
echo "2. Restored it into an empty database ($work)"

# 3. Compare every table, row by row, between the original and the restored database.
query() { npx wrangler d1 execute DB --local "$@" --json; }
# Only the rows: the JSON also carries timing metadata that differs between runs.
rows() { query "$@" | node -e 'console.log(JSON.stringify(JSON.parse(require("fs").readFileSync(0))[0].results))'; }
tables=$(query --command "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name" |
  node -e 'for (const r of JSON.parse(require("fs").readFileSync(0))[0].results) console.log(r.name)')
total=0
for t in $tables; do
  sql="SELECT * FROM \"$t\" ORDER BY rowid"
  a=$(rows --command "$sql")
  b=$(rows --persist-to "$work" --command "$sql")
  n=$(node -e 'console.log(JSON.parse(process.argv[1]).length)' "$a")
  if [ "$a" != "$b" ]; then
    echo "3. FAILED: table $t differs after restore" >&2
    exit 1
  fi
  printf '   %-14s %5s rows identical\n' "$t" "$n"
  total=$((total + n))
done
echo "3. OK: all tables restored identically ($total rows)."

# 4. The restored database knows which migrations it has, so new migrations apply cleanly.
if npx wrangler d1 migrations apply DB --local --persist-to "$work" 2>&1 | grep -q "No migrations to apply"; then
  echo "4. OK: the restored database is up to date with migrations/."
else
  echo "4. FAILED: migrations would run again on the restored database" >&2
  exit 1
fi
echo "   Backups contain personal data (names): delete them when no longer needed."
