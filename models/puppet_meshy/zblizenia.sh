SP=$1; export M=puppet; TX=../../textures/out_all/puppet2.png; H=../puppet_meshy/pup_tex.png
node ../../tools/anim_obj.js ../puppet_meshy/_g_cap.msh pliki/puppet.bfr 785 anim/puppet_n785.obj
node ark.js $SP/z1.png $TX $H 785 -1.9 0.1 32,-4,-20,2 & node ark.js $SP/z2.png $TX $H 785 3.7 0.2 32,-4,-20,2 & node ark.js $SP/z3.png $TX $H 785 3.4 0.1 32,0,-7,-3 & node ark.js $SP/z4.png $TX $H 785 -2.2 0.1 32,-2,-7,-3 & wait
powershell -NoProfile -ExecutionPolicy Bypass -Command "Add-Type -AssemblyName System.Drawing;\$r=New-Object Drawing.Bitmap 2080,520;\$g=[Drawing.Graphics]::FromImage(\$r);1..4|%{\$i=[Drawing.Image]::FromFile('$SP/z'+\$_+'.png');\$g.DrawImage(\$i,(New-Object Drawing.Rectangle ((\$_-1)*520),0,520,520),0,520,520,520,[Drawing.GraphicsUnit]::Pixel)};\$r.Save('$SP/zz.png')"
