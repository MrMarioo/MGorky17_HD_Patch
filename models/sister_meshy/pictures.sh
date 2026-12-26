# bash pictures.sh SCRATCH : sister_przed_po.png, sister_przed_po_tyl.png and sister_zblizenia.png from _z_cap.msh and sister_tex.png
set -e -o pipefail
SP=${1:?scratch folder}; H=$(pwd); PS="powershell -NoProfile -ExecutionPolicy Bypass -File"
w() { cygpath -w "$1"; }
(cd ../_test_anim && bash pozy.sh sister $H/sister_wzor.png $H/_z_cap.msh $H/sister_tex.png $SP "150,8,300,360,480,220")
L="spoczynek,chód,atak,atak (klęczy),ruch 1 (klęczy),śmierć"
$PS compare.ps1 "$(w $SP/a.png)" "$(w $SP/b.png)" "$(w $H/sister_przed_po.png)" "$L"
$PS compare.ps1 "$(w $SP/c.png)" "$(w $SP/d.png)" "$(w $H/sister_przed_po_tyl.png)" "$L"
node preview.js $SP/n1.png 0.4 0.1 "150,300" 640 "6:-.8,28,1.5,7" & node preview.js $SP/n2.png 0.9 0.2 "300,360" 640 "19:-.85,12,11,12" & wait
node preview.js $SP/n3.png 3.6 0.3 "150,360" 640 "8:-.8,24,-5,20" & node preview.js $SP/n4.png 0.5 0.05 "8,360" 640 "4:-.8,-8,0,14" & wait
$PS closeups.ps1 "$(w $SP)" "$(w $H/sister_zblizenia.png)"
