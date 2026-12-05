#!/usr/bin/env bash
# Rigenera la colonna sonora: render offline (Python + numpy + scipy) e codifica per il browser.
#   pip install numpy scipy   (ffmpeg con libopus e libmp3lame)
#   ./tools/music/build.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
tmp=$(mktemp -d)
python3 tools/music/render.py "$tmp/midnight-coin.wav"
out=app/public/static/audio
mkdir -p "$out"
ffmpeg -y -loglevel error -i "$tmp/midnight-coin.wav" -c:a libopus -b:a 96k -vbr on -application audio "$out/midnight-coin.ogg"
ffmpeg -y -loglevel error -i "$tmp/midnight-coin.wav" -c:a libmp3lame -q:a 6 "$out/midnight-coin.mp3"
rm -rf "$tmp"
ls -la "$out"
echo "Ricorda di incrementare TRACK_VERSION in app/public/static/js/music.js"
