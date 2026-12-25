# measure.sh: GPU and CPU times of all recorded frames with a gunshot, both depth modes, welding from scratch every frame (POMIAR=n repeats)
export POMIAR=${POMIAR:-300} BLYSKK=0.2 NOWE=${NOWE-1}
run() { for g in "GDEPTH=1 D16=1" ""; do echo "== $1 [${g:-own depth}] $5"; env $g $5 BLYSK=$2 timeout 55 ./test.exe ../$1.g17l ../$3 wyn/z $4 | grep -v "^\.\."; done; }
run 01__port_truck -650,1240,-60 klatka2.bin
run 01__port_truck -650,1240,-60 klatka2.bin "" POMIN=0
run 01__port_trabant -660,840,0 klatka_tb2.bin
run 01__port_citadel 0,0,-250 klatka_cit2.bin
run 01__port_bulldozer 0,0,0 klatka_bd.bin
run 01__port_heavy 640,200,100 klatka_hv3.bin ../klatka_hv.bin
