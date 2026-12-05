#!/usr/bin/env bash
# Encode a recorded frame sequence (frames.ffconcat) into an Instagram-ready MP4 with a silent AAC track.
set -euo pipefail
work="$1"
out="$2"
ffmpeg -y -loglevel error \
  -f concat -safe 0 -i "$work/frames.ffconcat" \
  -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=48000 \
  -vf "fps=30,scale=1080:1920:flags=lanczos,format=yuv420p" \
  -c:v libx264 -profile:v high -preset slow -crf 18 -movflags +faststart \
  -c:a aac -b:a 128k -shortest \
  "$out"
ffprobe -v error -show_entries format=duration,size -show_entries stream=codec_name,width,height -of compact "$out"
