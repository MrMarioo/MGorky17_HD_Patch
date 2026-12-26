# bash pictures.sh SCRATCH : thiefa_przed_po.png, thiefa_przed_po_tyl.png and thiefa_zblizenia.png; the first row is what the game has now
set -e -o pipefail
SP=${1:?scratch folder}; PS="powershell -NoProfile -ExecutionPolicy Bypass -File"
OLD="../raw_all/gfx_3d/thiefa.msh ../../textures/postacie/postacie_hd/FINAL_US_2K/thiefa.png"
A="_z_cap.msh thiefa_tex.png"; B="_z_cap.msh thiefa_tex_ciemna.png"
view() { node preview.js $SP/$1.png "${@:2}"; }
view v1 0.6 0.1 "-1,14,30,98,71" 560 "" $OLD $A $B & view v2 3.7 0.1 "-1,14,30,98,71" 560 "" $OLD $A $B & wait
view n1 0.35 0 "-1,71" 560 "10:0,24.4,1,2.1" $OLD $B & view n2 0.9 0.1 "-1,78" 560 "16:5.1,14.2,.7,2.2" $OLD $B & wait
view n3 0.3 -0.1 "14,30" 560 "24:0,13,0,4.8" $OLD $B & view n4 3.6 -0.05 "14,98" 560 "24:0,13,0,4.8" $OLD $B & view n5 1.5 0 "1,66" 560 "9:0,20.5,0,5" $OLD $B & view n6 -1.5 0 "19,84" 560 "9:0,20.5,0,5" $OLD $B & wait
$PS captions.ps1 "$(cygpath -w $SP)" "$(cygpath -w $PWD)"
