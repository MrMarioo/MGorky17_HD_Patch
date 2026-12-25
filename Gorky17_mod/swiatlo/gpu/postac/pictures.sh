# pictures.sh: final before/after pictures, needs test.exe
export BLYSKK=0.3; A="GDEPTH=1 D16=1"; TR="./test.exe ../01__port_truck.g17l ../klatka2.bin"; HV="./test.exe ../01__port_heavy.g17l ../klatka_hv3.bin"
env $A $TR wyn/f1; env $A BLYSK=-600,1345,-80 $TR wyn/f2; $HV wyn/f3 ../klatka_hv.bin; BLYSK=557,-109,85 $HV wyn/f4 ../klatka_hv.bin
D=$(cygpath -w $PWD/../../../../dokumenty); for p in truck heavy; do powershell -NoProfile -ExecutionPolicy Bypass -File picture.ps1 $p "$D\\raport_B_$p.png" </dev/null; done
