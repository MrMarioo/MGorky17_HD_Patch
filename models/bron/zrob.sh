S=/c/Users/Mario/Documents/gorky17_main_mod_folder/assets/3_obiekty; g=$1; m=$2; shift 2
node --max-old-space-size=3000 ../../tools/weapon2msh.js $S/$g.glb ../orig_all/$m.msh nowe/$m.msh "$@" > nowe/$m.log 2>&1; cat nowe/$m.log
