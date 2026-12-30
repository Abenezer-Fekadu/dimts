#!/bin/bash
# Rebuilds the language packs in app/public/packs from the upstream models (needs curl, python3 with numpy).
# To add a language: copy the last block with its .tzf, id and languages, then list the pack in app/public/packs/catalog.json
# with the size and SHA-256 this prints. Apps already installed find it there by themselves.
set -euo pipefail
cd "$(dirname "$0")/.."
REV=c2e03f26442ab2e4b9e14c3919a85eede2f86d84
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
get() { # name sha256
  curl -fsSL -o "$TMP/$1.gz" "https://raw.githubusercontent.com/dkaraush/tinyasr/$REV/models/$1.gz"
  echo "$2  $TMP/$1.gz" | sha256sum -c --quiet
  gunzip "$TMP/$1.gz"
}
get silero_vad.onnx 4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13
get tinypar.tpar e8b35212b43fd673de7fd86ced813fe44a2b126132a52b1c394d227e04917f4c
get am.tzf 51a75b6df8bdc1b1d220015c5a9849499dfe63b8e1c59b7e9d4fa5777f6bb827
mkdir -p app/public/packs
# the Amharic model file does not say how sentences end in fidel, so it is told here
python3 -I tools/pack.py --id am --langs am --version 1 --asr "$TMP/am.tzf" --vad "$TMP/silero_vad.onnx" --para "$TMP/tinypar.tpar" \
  --set lang.0.full_stop=። --set lang.0.ends=።፧ --set lang.0.trim=፣፤፥፦ -o app/public/packs/am-1.dmt

# English: of the four upstream models with English this one makes the fewest errors (FLEURS dev, 100 clips, word errors:
# en-ru-uk 7.8%, en-es-it-pt 8.1%, en-km 9.3%, en-fa 10.4%)
get en-ru-uk.tzf 5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53
python3 -I tools/pack.py --id en --langs en --version 1 --asr "$TMP/en-ru-uk.tzf" --vad "$TMP/silero_vad.onnx" --para "$TMP/tinypar.tpar" -o app/public/packs/en-1.dmt
