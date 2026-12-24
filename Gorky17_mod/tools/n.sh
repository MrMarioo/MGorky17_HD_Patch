#!/bin/bash
# bash n.sh script.js args...  - runs a node tool, retrying random node crashes (exit code above 1); script errors (exit 1) stop at once
D=$(dirname "$0"); S=$1; shift; L=$(mktemp)
for i in 1 2 3 4 5 6 7 8; do node --single-threaded-gc --max-old-space-size=4000 $D/$S "$@" > $L 2>&1; r=$?; [ $r -le 1 ] && break; echo "retry, exit $r" >&2; done
cat $L; rm -f $L; exit $r
