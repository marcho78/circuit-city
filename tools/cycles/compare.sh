#!/usr/bin/env bash
# A review copy at native resolution, with the browser on the left.
set -euo pipefail
dest="${CC_OUT:-work/cycles/motion}"
live="${1:-work/film/high.mp4}"
movie="$dest/dive-cycles.mp4"
pair="$dest/comparison.mp4"
for input in "$live" "$movie"; do
  spec=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate,nb_frames -of csv=p=0 "$input")
  [[ "$spec" == "960,540,24/1,120" ]] || { echo "Expected 120 frames at 960x540 and 24 fps, found $spec in $input"; exit 1; }
done
ffmpeg -hide_banner -y -filter_complex_threads 4 -i "$live" -i "$movie" -filter_complex "
[0:v]scale=in_color_matrix=auto:in_range=tv:out_range=pc,format=rgb24[left];
[1:v]scale=in_color_matrix=bt709:in_range=tv:out_range=pc,format=rgb24[right];
[left][right]hstack=inputs=2:shortest=1,pad=1920:608:0:0:color=0x0c111b,
drawbox=x=32:y=563:w=3:h=22:color=0x5ceacb:t=fill,
drawbox=x=992:y=563:w=3:h=22:color=0xeab370:t=fill,
drawtext=font=monospace:text='Three.js   /   Live browser':x=50:y=574-text_h/2:fontsize=19:fontcolor=0xe4ecf7,
drawtext=font=monospace:text='Blender   /   Cycles':x=1010:y=574-text_h/2:fontsize=19:fontcolor=0xe4ecf7,
scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709[out]" \
  -map '[out]' -an -frames:v 120 -threads 5 -preset fast -c:v libx264 -crf 14 \
  -color_primaries bt709 -color_trc iec61966-2-1 -colorspace bt709 -movflags +faststart "$dest/review-pending.mp4" 2> "$dest/comparison.log"
mv "$dest/review-pending.mp4" "$pair"
ffprobe -v error -select_streams v:0 -count_frames -show_entries stream=width,height,r_frame_rate,duration,nb_read_frames,color_range,color_primaries,color_space,color_transfer -of json "$pair" | tee "$dest/comparison.json"
