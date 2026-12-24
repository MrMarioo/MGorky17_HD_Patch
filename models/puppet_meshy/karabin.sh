# bash karabin.sh SCRATCH [cut] [scale] : puppet with Garcia's gun -> _k_cap.msh + pup_tex3.png, renders SCRATCH/kar.png
set -e -o pipefail; SP=$1; T=../../tools; W=$(pwd -W); S=0.8; export M=puppet
[ -f _s8.msh ] || { bash $T/n.sh uv_shrink.js _b_cap.msh _s8.msh $S
powershell -NoProfile -ExecutionPolicy Bypass -Command "Add-Type -AssemblyName System.Drawing;\$i=[Drawing.Image]::FromFile('$SP/23_puppet.jpg');\$n=[int][Math]::Round(2048*$S);\$r=New-Object Drawing.Bitmap 2048,2048,([Drawing.Imaging.PixelFormat]::Format24bppRgb);\$g=[Drawing.Graphics]::FromImage(\$r);\$g.InterpolationMode='HighQualityBicubic';\$g.PixelOffsetMode='HighQuality';\$g.DrawImage(\$i,0,0,\$n,\$n);\$r.Save('$W/_s8.png')"; }
node karabin.js _s8.msh _s8.png ../raw_all/gfx_3d/garcia.msh ../../Gorky17_mod/tekstury_nowe/garcia.png _k.msh pup_tex3.png $S ${3:-1.1} ${2:-3}
bash $T/n.sh msh_infl_cap.js _k.msh _k_cap.msh 60000
cd ../_test_anim; node $SP/dump.js ../puppet_meshy/_k_cap.msh anim/puppet_n9000.obj >/dev/null; node $SP/dump.js ../orig/puppet.msh anim/puppet_o9000.obj >/dev/null
for k in 192 785; do for x in o:../orig/puppet.msh n:../puppet_meshy/_k_cap.msh; do node ../../tools/anim_obj.js ${x#*:} pliki/puppet.bfr $k anim/puppet_${x%%:*}$k.obj & done; done; wait
TX=../../textures/out_all/puppet2.png; H=../puppet_meshy/pup_tex3.png
node ark.js $SP/k1.png $TX $H 9000 0.5 0.12 & node ark.js $SP/k2.png $TX $H 192 0.5 0.12 & node ark.js $SP/k3.png $TX $H 9000 0.3 0.05 28,8,-20,10 & node ark.js $SP/k4.png $TX $H 9000 1.6 0.05 28,8,-20,10 & node ark.js $SP/k5.png $TX $H 192 0.8 0.15 34,8,-14,8 & node ark.js $SP/k6.png $TX $H 192 2.6 0.3 28,8,-14,6 & node ark.js $SP/k7.png $TX $H 192 -0.6 0.1 34,8,-14,8 & wait
powershell -NoProfile -ExecutionPolicy Bypass -Command "Add-Type -AssemblyName System.Drawing;\$r=New-Object Drawing.Bitmap 2080,1040;\$g=[Drawing.Graphics]::FromImage(\$r);1..7|%{\$i=[Drawing.Image]::FromFile('$SP/k'+\$_+'.png');\$n=\$_-1;\$g.DrawImage(\$i,(New-Object Drawing.Rectangle ((\$n%4)*520),([Math]::Floor(\$n/4)*520),520,520),0,520,520,520,[Drawing.GraphicsUnit]::Pixel)};\$r.Save('$SP/kar.png')"
