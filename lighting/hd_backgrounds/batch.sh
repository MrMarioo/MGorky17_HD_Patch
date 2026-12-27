#!/bin/bash
# batch.sh [JOBS] - builds every background whose AI image is finished and which has no .check file yet
cd "$(dirname "$0")"
for f in ai/*.png; do
  n=$(basename "$f" .png)
  [ -f "out/$n.check" ] && [ "out/$n.check" -nt faithful.js ] && continue
  [ -n "$(find "$f" -mmin +0.3)" ] && printf '%s\0' "$n"
done | xargs -0 -r -P "${1:-3}" -I{} bash run.sh {}
