#!/usr/bin/env bash
# Encode a silent side-by-side evaluation candidate. The source PNGs stay intact.
set -euo pipefail
dest="${CC_OUT:-work/cycles/motion}"
movie="$dest/dive-cycles.mp4"
ffmpeg -hide_banner -y -filter_threads 4 -framerate 24 -start_number 0 -i "$dest/frames/%04d.png" -frames:v 120 \
  -vf 'scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p' \
  -c:v libx264 -crf 15 -preset medium -threads 6 -an -movflags +faststart \
  -color_primaries bt709 -color_trc iec61966-2-1 -colorspace bt709 "$movie" 2> "$dest/encode.log"
ffprobe -v error -select_streams v:0 -count_frames \
  -show_entries stream=codec_name,width,height,pix_fmt,r_frame_rate,duration,nb_read_frames,color_space,color_range,color_primaries,color_transfer \
  -of json "$movie" > "$dest/probe.json"
ffmpeg -hide_banner -loglevel error -i "$movie" -vf 'signalstats,metadata=mode=print:file=-' -an -f null - > "$dest/signal.log"
python tools/cycles/verify.py "$dest" "${CC_SOURCE:-work/cycles/live}" | tee "$dest/verify.log"
