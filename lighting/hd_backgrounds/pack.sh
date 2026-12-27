#!/bin/bash
# pack.sh [NAME...] - out\NAME.png -> g17h\NAME.g17h, built twice and compared; without names packs everything
cd "$(dirname "$0")"
mkdir -p g17h
if [ $# = 0 ]; then
  for f in out/*.png; do printf '%s\0' "$(basename "$f" .png)"; done | xargs -0 -P 4 -n 4 bash pack.sh
  exit
fi
for n in "$@"; do
  for t in 1 2 3 4; do
    node ../gpu/hd_background.js "out/$n.png" "g17h/$n.g17h" > /dev/null || continue
    a=$(md5sum < "g17h/$n.g17h")
    node ../gpu/hd_background.js "out/$n.png" "g17h/$n.tmp" > /dev/null || continue
    b=$(md5sum < "g17h/$n.tmp")
    [ "$a" = "$b" ] && break
  done
  rm -f "g17h/$n.tmp"
  [ "$a" = "$b" ] && echo "ok ${a:0:8} $n" || echo "BAD $n"
done
