#!/usr/bin/env bash
# Run after sampling the trajectory with drives.mjs. FIRST and LAST are inclusive.
set -eu
dest="${CC_OUT:-work/cycles/motion}"
log="$dest/render${FIRST:+-$FIRST}.log"
OPENBLAS_NUM_THREADS=1 "${BLENDER:-$HOME/.local/bin/blender}" -b --factory-startup -t 7 --python-exit-code 1 -P tools/cycles/motion.py -- high --out "$dest" --source "${CC_SOURCE:-work/cycles/live}" --width 960 --samples 16 --aperture .015 "$@" > "$log" 2>&1 || { tail -30 "$log"; exit 1; }
tail -8 "$log"
