# run_all.sh: build and run all recorded frames (POMIAR=n repeats)
T=./test.exe
$T ../01__port_truck.g17l ../klatka2.bin wyn/tr
$T ../01__port_trabant.g17l ../klatka_tb2.bin wyn/tb
$T ../01__port_citadel.g17l ../klatka_cit2.bin wyn/cit
$T ../01__port_bulldozer.g17l ../klatka_bd.bin wyn/bd
$T ../01__port_heavy.g17l ../klatka_hv3.bin wyn/hv ../klatka_hv.bin
