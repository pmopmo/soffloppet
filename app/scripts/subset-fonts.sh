#!/bin/sh
# Rebuilds the Latin subsets of Inter that the PDF templates embed.
# Needs fonttools (not a project dependency):  python3 -m venv /tmp/ft && /tmp/ft/bin/pip install fonttools
# Usage: PYFTSUBSET=/tmp/ft/bin/pyftsubset sh scripts/subset-fonts.sh
# Character set: Basic Latin, Latin-1, Latin Extended-A (Swedish, Nordic, most European names),
# typographic quotes and dashes, bullet, ellipsis, euro. Names outside it are rejected by the form.
set -eu
cd "$(dirname "$0")/.."
PYFTSUBSET="${PYFTSUBSET:-pyftsubset}"
UNICODES="U+0020-007E,U+00A0-00FF,U+0100-017F,U+2013-2014,U+2018-201E,U+2022,U+2026,U+20AC"
for weight in Regular Bold; do
  "$PYFTSUBSET" "fonts/source/Inter-$weight.ttf" --unicodes="$UNICODES" --layout-features='' \
    --no-hinting --name-IDs='*' --notdef-outline --output-file="fonts/Inter-$weight-latin.ttf"
done
echo "Wrote fonts/Inter-Regular-latin.ttf and fonts/Inter-Bold-latin.ttf"
