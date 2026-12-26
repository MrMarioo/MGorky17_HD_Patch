#!/bin/bash
# bash pictures.sh SCRATCH : kozov_przed_po.png, kozov_przed_po_tyl.png and kozov_zblizenia.png from _z_cap.msh and both textures
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "${1:?scratch folder}")
H=$(pwd)
mkdir -p "$SP"
PS="powershell -NoProfile -ExecutionPolicy Bypass -File"
export MSYS_NO_PATHCONV=1
try() {
    for i in 1 2 3 4 5; do
        node --single-threaded-gc preview.js "$@" 2> /dev/null && return
    done
    echo "no picture $1"
    exit 1
}
tile() { $PS tile.ps1 "$(cygpath -w "$SP")" "$2" "$(cygpath -w "$SP/$1.png")" $3; }
shot() {
    local o=$1
    shift
    rm -f "$SP/$o"{,_ab,_b}.png
    try "$SP/${o}_ab.png" "$@"
    ONLY=n NEWTEX=kozow_tex_B.png try "$SP/${o}_b.png" "$@"
    tile $o ${o}_ab,${o}_b down
}
cap() { $PS captions.ps1 "$(cygpath -w "$SP/$1.png")" "$(cygpath -w "$H/$2")" "$(printf %s "$3" | base64 -w0)"; }
finish() {
    for j in $(jobs -p); do
        wait $j
    done
}
F="250,4325,4700@pistolet@one_hand,1040"
L="spoczynek|chód|strzał z pistoletu|kucnięcie"
shot front 0.45 0.1 "$F" 620 &
shot back 3.6 0.15 "$F" 620 &
finish
cap front kozov_przed_po.png "$L"
cap back kozov_przed_po_tyl.png "$L"
shot c1 0.35 0.05 250 560 "15:0,24.6,0,2.9" &
shot c2 2.5 0.15 250 560 "13:0,23,-1,3.2" &
shot c3 -1.2 0.1 4700@pistolet@one_hand 560 "28:-13,21.7,-1.4,2" &
finish
shot c4 2.2 0.1 4690@pistolet@one_hand 560 "28:-13,21.7,-1.4,2" &
shot c5 3.5 0.15 250 560 "12:0,18,-3,3.8" &
shot c6 1.1 0.1 4325 560 "11:2.6,15.4,-1,3" &
finish
tile close c1,c2,c3,c4,c5,c6 across
cap close kozov_zblizenia.png "twarz i kołnierz|kołnierz z tyłu|dłoń z pistoletem|chwyt od wewnątrz|torby na plecach|ładownica na biodrze"
