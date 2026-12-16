#!/usr/bin/env bash
# Makes the font that PDFs use for letters the built-in PDF fonts do not have (Greek, Cyrillic, more Latin).
# Run once by a maintainer; the result is kept in the repository (src/assets/fonts), so building the app
# and the app itself never go online.
#
#   python3 -m venv /tmp/fontvenv && /tmp/fontvenv/bin/pip install fonttools==4.55.3
#   PYFTSUBSET=/tmp/fontvenv/bin/pyftsubset scripts/make-pdf-font.sh
#
# Font: Noto Sans 2.015 (SIL Open Font License 1.1), pinned to one commit, checked by SHA-256.
set -euo pipefail
cd "$(dirname "$0")/.."
PYFTSUBSET="${PYFTSUBSET:-pyftsubset}"
COMMIT=28b15b4b43b7bed62b5cf6e6b0b5ff5846270535   # notofonts/notofonts.github.io, Noto Sans 2.015
BASE="https://raw.githubusercontent.com/notofonts/notofonts.github.io/$COMMIT/fonts/NotoSans/unhinted/ttf"
OFL="https://raw.githubusercontent.com/notofonts/latin-greek-cyrillic/NotoSans-v2.015/OFL.txt"
declare -A SHA=(
  [NotoSans-Regular.ttf]=f3961a9cde016d41a4879aecda1474d3a36d6bf54fa0e4643de029cc2248b0e8
  [NotoSans-Bold.ttf]=87cb2d84472a7d66da659ee47b6cdb9552326e8c128245231f191b6ac72529d9
  [OFL.txt]=cee9892f9f0cc8fe882c9e9537ee6a89621d86ee7ceaf70b02e2b2b1c25c061a
)
# Latin (with Latin-1, Extended-A/B and Additional), combining accents, Greek (and Extended), Cyrillic
# (and Supplement), punctuation, currency signs, letter-like symbols and arrows.
UNICODES="U+0020-007E,U+00A0-024F,U+0300-036F,U+0370-03FF,U+0400-052F,U+1E00-1EFF,U+1F00-1FFF,U+2000-206F,U+20A0-20CF,U+2100-214F,U+2190-21FF,U+2212,U+FFFD"

OUT=src/assets/fonts
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
curl -sfL -o "$TMP/OFL.txt" "$OFL"
for f in NotoSans-Regular.ttf NotoSans-Bold.ttf; do curl -sfL -o "$TMP/$f" "$BASE/$f"; done
for f in "${!SHA[@]}"; do
  echo "${SHA[$f]}  $TMP/$f" | sha256sum -c --quiet || { echo "Checksum mismatch for $f. Nothing was changed."; exit 1; }
done
mkdir -p "$OUT"
for style in Regular Bold; do
  "$PYFTSUBSET" "$TMP/NotoSans-$style.ttf" --unicodes="$UNICODES" --layout-features='' --no-hinting \
    --name-IDs='*' --name-legacy --name-languages='*' --output-file="$OUT/NotoSans-$style-subset.ttf"
done
cp "$TMP/OFL.txt" "$OUT/OFL.txt"
ls -l "$OUT"
