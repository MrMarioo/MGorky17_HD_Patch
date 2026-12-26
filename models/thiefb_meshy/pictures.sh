# bash pictures.sh SCRATCH : thiefb_przed_po.png, thiefb_przed_po_tyl.png and thiefb_zblizenia.png from _z_cap.msh and both textures
set -e -o pipefail
SP=${1:?scratch folder}; H=$(pwd); PS="powershell -NoProfile -ExecutionPolicy Bypass -File"
export MSYS_NO_PATHCONV=1
X="../orig/thiefb.msh|../../textures/out_all/thiefb.png;_z_cap.msh|thiefb_tex.png;_z_cap.msh|thiefb_tex_ciemna.png"
shot() { local o=$1; shift; rm -f $SP/$o.png; for i in 1 2 3 4 5; do node --max-old-space-size=3000 preview.js $SP/$o.png "$X" "$@" 2> /dev/null && return; done; echo "no picture $o"; exit 1; }
cap() { $PS captions.ps1 "$(cygpath -w $SP/$1.png)" "$(cygpath -w $H/$2)" "$(printf %s "$3" | base64 -w0)"; }
shot front 0.45 .08 0,30,62,75,90 520 & shot back 3.6 .12 0,30,62,75,90 520 & wait
L="postawa modelu|spoczynek|chód 1|chód 2|chód 3"
cap front thiefb_przed_po.png "$L"
cap back thiefb_przed_po_tyl.png "$L"
shot c1 -0.35 .05 0 560 "0,24.7,1,2.3" & shot c2 -1.3 .05 62 560 "-4,13,1,3" & shot c3 -0.7 .1 90 560 "-3.6,13,1,3" & wait
shot c4 1.1 .05 62 560 "16:4.8,13.4,-.3,3" & shot c5 3.5 .15 75 560 "0,20.6,-2,3.6" & shot c6 1.35 .05 90 560 "0,20.4,-.5,4" & wait
$PS tile.ps1 "$(cygpath -w $SP)" "c1,c2,c3,c4,c5,c6" "$(cygpath -w $SP/close.png)"
cap close thiefb_zblizenia.png "twarz i czapka|prawa dłoń, chód|dłoń i futerał, chód|lewa dłoń, chód|plecak, chód|bark i szelki, chód"
