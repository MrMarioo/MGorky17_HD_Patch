#!/bin/bash
# ai.sh NAME.png... - 4x upscale one by one; the program exits with 0 even after losing the card, so every result is compared with the original
cd "$(dirname "$0")"
B=../../textures/upscale/bin
for n in "$@"; do
  for t in 1 2 3 4; do
    rm -f "ai/$n"
    $B/realesrgan-ncnn-vulkan.exe -i "src_png/$n" -o "ai/$n" -m $B/models -n realesrgan-x4plus -s 4 -t 160 -g 0 > ai.log 2>&1
    r=$(node check_ai.js "$n")
    echo "$r (try $t, card errors: $(grep -a -c failed ai.log))"
    [ "${r:0:2}" = ok ] && break
    sleep 5
  done
done
