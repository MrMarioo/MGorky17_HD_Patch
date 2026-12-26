# bash pictures.sh SCRATCH : girl_przed_po.png, girl_przed_po_tyl.png, girl_zblizenia.png and girl_A_i_B.png; the first row is what the game has now
set -e -o pipefail
SP=${1:?scratch folder}; PS="powershell -NoProfile -ExecutionPolicy Bypass -File"
OLD="../raw_all/gfx_3d/girl.msh ../../textures/postacie/postacie_hd/FINAL_US_2K/child.png"
A="_z_cap.msh child_tex.png"; B="_z_cap.msh child_tex_ciemna.png"
view() { node preview.js $SP/$1.png "${@:2}"; }
view v1 0.6 0.1 "-1,8,15,95,125" 560 "" $OLD $A $B & view v2 3.7 0.1 "-1,8,15,95,125" 560 "" $OLD $A $B & wait
view n1 0.35 0.05 "-1,55" 560 "18:-16.5,23.3,-8.2,4.8" $OLD $B & view n2 0.9 0.1 "-1,125" 560 "30:-12.3,6,-6.7,2.6" $OLD $B & wait
view n3 0.9 0.12 "-1,8" 560 "17:-16.7,-5.4,-9.4,5" $OLD $B & view n4 1.57 0 "8,16" 560 "17:-16.7,1,-9.4,7" $OLD $B & wait
view n5 3.5 0.05 "-1,125" 560 "18:-16.5,23.3,-8.2,4.8" $OLD $B & view n6 -1.57 0 "8,16" 560 "17:-16.7,1,-9.4,7" $OLD $B & wait
view q1 0.5 0.1 "-1" 1000 "" $OLD $A $B & view q2 3.6 0.1 "-1" 1000 "" $OLD $A $B & view q3 0.35 0.05 "-1" 700 "18:-16.5,23.3,-8.2,4.8" $OLD $A $B & wait
$PS captions.ps1 "$(cygpath -w $SP)" "$(cygpath -w $PWD)"
$PS versions.ps1 "$(cygpath -w $SP)" "$(cygpath -w $PWD/girl_A_i_B.png)"
