#!/bin/bash
# run.sh NAME... - builds each background twice (the CPU here can miscompute), compares both builds, then checks the saved file
cd "$(dirname "$0")"
for n in "$@"; do
  for t in 1 2 3 4 5 6; do
    node faithful.js "$n" > "out/$n.log" 2>&1 || continue
    a=$(cat "out/$n.png" "maps/$n.png" | md5sum | cut -c1-8)
    [ "$a" = "$b" ] && break
    b=$a
  done
  [ "$a" = "$b" ] || echo "$n: NO TWO EQUAL BUILDS"
  b=
  cat "out/$n.log"
  node check.js "$n" | tee "out/$n.check"
done
