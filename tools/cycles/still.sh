#!/usr/bin/env bash
# Run from project root. One Blender process and one still at a time.
set -eu
pose="$1"
dest="$2"
shift 2
mkdir -p "$dest"
nvidia-smi --query-gpu=memory.free --format=csv,noheader
OPENBLAS_NUM_THREADS=1 "${BLENDER:-$HOME/.local/bin/blender}" -b --factory-startup -t 7 --python-exit-code 1 -P tools/cycles/render.py -- "$pose" --out "$dest" "$@" > "$dest/$pose.log" 2>&1 || { tail -30 "$dest/$pose.log"; exit 1; }
tail -8 "$dest/$pose.log"
