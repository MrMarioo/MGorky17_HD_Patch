#!/bin/bash
# sheets.sh OUTDIR NAME... - comparison sheets of the spots chosen by check.js
cd "$(dirname "$0")"
d=$1
shift
printf '%s\0' "$@" | xargs -0 -P 3 -I{} bash -c 'powershell -NoProfile -ExecutionPolicy Bypass -File review.ps1 -Name "$1" -Out "$2\\$1.png" -Spots "$(cut -d"|" -f6 "out/$1.check")" -NoMap' _ {} "$d"
