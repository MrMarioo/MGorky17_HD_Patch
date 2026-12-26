# bash pictures.sh SCRATCH : lamar_przed_po.png, lamar_przed_po_tyl.png and lamar_zblizenia.png; the first row is what the game has now
set -e -o pipefail
SP=${1:?scratch folder}; PS="powershell -NoProfile -ExecutionPolicy Bypass -File"
A=lamar_tex.png; B=lamar_tex_ciemna.png; POSES="0,1438,1410@pistolet,150,1187"
view() { NEWTEX=$1 ONLY=$2 node preview.js $SP/$3.png "${@:4}"; }
view $A "" v1 0.45 0.1 $POSES 560 & view $B n v1b 0.45 0.1 $POSES 560 & wait
view $A "" v2 3.6 0.1 $POSES 560 & view $B n v2b 3.6 0.1 $POSES 560 & wait
view $B "" n1 0.35 0.05 "0,1300" 560 "14:0,14.2,-1,2.9" & view $B "" n2 0 0 "0,1410@pistolet" 560 "28:-3.6,3.9,-1,1.6" & wait
view $B "" n3 1.57 0 "0,1410@pistolet" 560 "22:3.9,3.9,-1.3,1.6" & view $B "" n4 0.5 0.1 "1438,150" 560 "0:0,0,-1.4,5" & wait
view $B "" n5 3.6 0 "1438,150" 560 "0:0,0,-1.4,5" & view $B "" n6 0 -0.9 "0,1438" 560 "0:0,0,-1.4,4.5" & wait
view $B "" n7 1.57 0 "1410@pistolet,981" 560 "13:2.6,8.6,-1.6,2.6" & view $B "" n8 4.71 0 "1410@pistolet,981" 560 "13:-2.6,8.6,-1.6,2.6" & wait
view $B "" n9 0.45 0.15 "1410@pistolet,1597" 560 "13:3,12.5,-1.4,3.2" & view $B "" n10 -0.45 0.15 "1410@pistolet,1705" 560 "13:-3,12.5,-1.4,3.2" & wait
for f in v1 v1b v2 v2b n1 n2 n3 n4 n5 n6 n7 n8 n9 n10; do [ -s $SP/$f.png ]; done
$PS captions.ps1 "$(cygpath -w $SP)" "$(cygpath -w $PWD)"
