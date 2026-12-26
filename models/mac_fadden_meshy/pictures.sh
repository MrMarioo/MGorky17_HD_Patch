# bash pictures.sh SCRATCH : before/after pictures; A = colours from Meshy, B = hues of the original texture
set -e -o pipefail
SP=$1; HERE=$PWD
view() { bash ../../tools/n.sh ../models/mac_fadden_meshy/preview.js "$@"; }
label() { powershell -NoProfile -ExecutionPolicy Bypass -File captions.ps1 "$(cygpath -w $HERE/$1)" "$2" "$3" "$4"; }
W() { cygpath -w $SP/$1.png; }
AB='mf_tex.png;mf_tex_matched.png' B=mf_tex_matched.png
F='4060,4411,2963@pistolet@one_hand,1660@riffle@two_hands,333'
ROWS="PRZED|PO, wersja A~barwy z Meshy|PO, wersja B~barwy jak w oryginale"
COLS="spoczynek|chód|strzał z pistoletu|strzał z karabinu|kucnięcie"
NEWTEX=$AB view $SP/v1.png -.55 .12 "$F" 560
NEWTEX=$AB view $SP/v2.png 2.6 .12 "$F" 560
label mac_fadden_przed_po.png "$ROWS" "$COLS" "$(W v1)"
label mac_fadden_przed_po_tyl.png "$ROWS" "$COLS" "$(W v2)"
export NEWTEX=$AB
view $SP/c1.png .45 .05 4060 620 26:-.1,23.6,.6,2.5
view $SP/c2.png 2.5 .1 4060 620 26:-.1,22.9,0,2.8
view $SP/c3.png -1.2 .3 2963@pistolet@one_hand 620 20:-2.2,13,-3.7,2.2
view $SP/c4.png .1 .1 1660@riffle@two_hands 620 20:-2.2,13,-3.7,2.4
view $SP/c5.png .5 .1 333 620 6:0,14.3,.3,4
label mac_fadden_zblizenia.png "$ROWS" "twarz i włosy|kucyk i kołnierz|dłonie, pistolet|dłonie, karabin|dół kurtki w kucnięciu" "$(W c1),$(W c2),$(W c3),$(W c4),$(W c5)"
