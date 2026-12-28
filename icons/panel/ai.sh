#!/bin/bash
# ai.sh [DIR] - 4x upscale of DIR/sheets/*.png into DIR/ai/ (this folder by default)
cd "$(dirname "$0")"
B=$(cd ../../textures/upscale/bin && pwd)
cd "${1:-.}"
for f in sheets/*.png; do
  n=$(basename "$f")
  for t in 1 2 3; do
    rm -f "ai/$n"
    $B/realesrgan-ncnn-vulkan.exe -i "$f" -o "ai/$n" -m $B/models -n realesrgan-x4plus -s 4 -t 160 -g 0 > ai.log 2>&1
    [ "$(grep -a -c failed ai.log)" = 0 ] && [ -s "ai/$n" ] && break
  done
  echo "$n $(date +%T) try $t"
done
