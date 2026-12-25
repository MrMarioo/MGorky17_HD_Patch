# bash koniec.sh SCRATCH : tests of _z_cap.msh in the real animations and the three final pictures
set -e -o pipefail
SP=$1; T=../../tools; I=../models/sinner_meshy; PS="powershell -NoProfile -ExecutionPolicy Bypass -File"
FR=190,509,20,452,410,380; L="spoczynek,chód,atak,uderzenie ogonem,trafienie,śmierć"
bash $T/n.sh $I/kontrola.js
(cd ../_test_anim; bash $T/n.sh anim_wszystkie.js sinner3.msh ../sinner_meshy/_z_cap.msh | cut -c1-140)
bash $T/n.sh $I/widok.js $SP/pp.png 0.6 0.3 $FR 520 & a=$!
bash $T/n.sh $I/widok.js $SP/pt.png 3.6 0.35 $FR 520 & b=$!
wait $a; wait $b
n=0
z() { n=$((n + 1)); NEW=1 bash $T/n.sh $I/widok.js $SP/z$n.png $1 $2 $3 640 $4 & [ $((n % 4)) = 0 ] && wait; true; }
z 0 0.1 190 b17,5
z 1.3 0.1 20 b17,5.2
z 0.4 0.2 380 b17,5.2
z 3.0 0.6 190 b5,5.6
z 1.3 0.1 509 b7,3.4
z 1.57 0.05 13 b4,3.6
z 0.9 0.3 452 b2,4.6
z 0.6 0.4 190 b16,2.2
z 1.0 0.3 20 b7,3
z -0.8 0.3 20 b12,3
z -0.8 0.3 380 b12,3
z -0.8 0.3 509 b12,3
wait
$PS podpisy.ps1 "$(cygpath -w $SP/pp.png)" "$(cygpath -w $PWD/sinner_przed_po.png)" "$L" & a=$!
$PS podpisy.ps1 "$(cygpath -w $SP/pt.png)" "$(cygpath -w $PWD/sinner_przed_po_tyl.png)" "$L" & b=$!
$PS siatka.ps1 "$(cygpath -w $SP)" "$(cygpath -w $PWD/sinner_zblizenia.png)" "tarcza w szczelinie,tarcza w ataku,tarcza w śmierci,szczelina z tyłu,lewy bark w chodzie,nasada ogona w ataku,ogon w uderzeniu,szpony,lewy bark w ataku,prawy bark w ataku,prawy bark w śmierci,prawy bark w chodzie" & c=$!
wait $a; wait $b; wait $c
