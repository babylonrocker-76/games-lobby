#!/usr/bin/env bash
# Rigenera le colonne sonore della lobby: render offline (Python + numpy + scipy) e codifica per il browser.
#   pip install numpy scipy   (ffmpeg con libopus e libmp3lame)
#   ./tools/music/build.sh            # tutti i brani
#   ./tools/music/build.sh groove     # solo quelli il cui nome contiene "groove"
set -euo pipefail
cd "$(dirname "$0")/../.."
out=app/public/static/audio
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# nome del file audio : script che lo genera
for entry in midnight-coin:render.py midnight-groove:render_funk.py; do
  name=${entry%%:*}; script=${entry#*:}
  [[ -n "${1:-}" && "$name" != *"$1"* ]] && continue
  echo "== $name ($script)"
  python3 "tools/music/$script" "$tmp/$name.wav"
  ffmpeg -y -loglevel error -i "$tmp/$name.wav" -c:a libopus -b:a 96k -vbr on -application audio "$out/$name.ogg"
  ffmpeg -y -loglevel error -i "$tmp/$name.wav" -c:a libmp3lame -q:a 6 "$out/$name.mp3"
done
ls -la "$out"
echo "Ricorda di incrementare la 'version' del brano in TRACKS (app/public/static/js/music.js)"
