#!/usr/bin/env bash
set -euo pipefail
source_wav=${1:-$(echo work/audio/*-37s*.wav)}
ffmpeg -hide_banner -loglevel error -y -i "$source_wav" -filter_complex "
 [0:a]atrim=start=0:end=5.55,asetpts=PTS-STARTPTS,volume=-1dB[a];
 [0:a]atrim=start=5.74:end=7.9,asetpts=PTS-STARTPTS,afade=out:st=1.88:d=0.23[b];
 [0:a]atrim=start=20.5:end=31.9,asetpts=PTS-STARTPTS,afade=out:st=10.98:d=0.32[c];
 [0:a]atrim=start=31.9:end=36.52,asetpts=PTS-STARTPTS,afade=out:st=4.14:d=0.4[d];
 [0:a]atrim=start=12:end=19,asetpts=PTS-STARTPTS,volume=-8dB[e];
 [0:a]atrim=start=0.55:end=3.4,asetpts=PTS-STARTPTS,asetrate=41000,aresample=48000,volume=-3dB,apad=whole_dur=7[f];
 [e][f]amix=inputs=2,afade=in:st=0:d=0.13,afade=out:st=6.3:d=0.7[g]" \
 -map "[a]" -c:a libopus -b:a 104k public/audio/pickup.webm \
 -map "[b]" -c:a libopus -b:a 98k public/audio/latch.webm \
 -map "[c]" -c:a libopus -b:a 110k public/audio/orbit.webm \
 -map "[d]" -c:a libopus -b:a 100k public/audio/vision.webm \
 -map "[g]" -c:a libopus -b:a 96k public/audio/motor.webm
