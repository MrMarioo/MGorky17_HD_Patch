Add-Type -AssemblyName System.Drawing
$src="$PWD\png";$out='C:\Users\Mario\Documents\gorky17_main_mod_folder\assets\2_ikony'
$por='sullivan','ovitz','trantigne','bt','hutchens','macfadden','kozov','lamare','slavsky','nato oficer','nato g3 capitan','nato g3 soldier','thief_a','thief_b','child','medusa','smutant'
$bron=@();$prz=@();$pot=@()
$bw='axe bagnet bejsbol blaster bomb_stun bomb_time chaingun chaingunammo crowbar dartgun darts decha explosives fist flamethrower flaregun flares grenade grenade_dazzling grenade_defend grenade_paralysing grenade_teargas hammer ionrifle karabinico kastet knife_throwing liquidthrower molotov napalm napalmthrower pistolammo pistolet revolverammo rewolwer riffle riffleammo rock rocketluncher rockets sabre shocker shotgun shotgunammo sztylet truncheon medusalong medusashort'.Split(' ')
foreach($f in Get-ChildItem $src -Filter 'icons__*_0.png'){$n=$f.Name -replace '^icons__|_0\.png$','';$m=[Drawing.Image]::FromFile($f.FullName);$w=$m.Width;$h=$m.Height;$m.Dispose();if($por -contains $n){}elseif($w -eq 92 -and $h -eq 85){$pot+=$n}elseif($bw -contains $n){$bron+=$n}else{$prz+=$n}}
$map=@()
function New-Sheet($pre,$names,$cols,$rows){$per=$cols*$rows;$cw=[int](1536/$cols);$ch=[int](1024/$rows);for($s=0;$s*$per -lt $names.Count;$s++){$b=New-Object Drawing.Bitmap 1536,1024,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($b);$g.Clear([Drawing.Color]::Magenta);$g.InterpolationMode='HighQualityBicubic';$g.PixelOffsetMode='HighQuality';$file="$pre$($s+1).png";for($i=0;$i -lt $per -and $s*$per+$i -lt $names.Count;$i++){$n=$names[$s*$per+$i];$m=[Drawing.Image]::FromFile("$src\icons__${n}_0.png");$k=[Math]::Min(0.84*$cw/$m.Width,0.84*$ch/$m.Height);$w=[int]($m.Width*$k);$h=[int]($m.Height*$k);$x=($i%$cols)*$cw+[int](($cw-$w)/2);$y=[int][Math]::Floor($i/$cols)*$ch+[int](($ch-$h)/2);$g.DrawImage($m,$x,$y,$w,$h);$m.Dispose();$script:map+=[pscustomobject]@{arkusz=$file;pole=$i+1;ikona=$n;x=$x;y=$y;w=$w;h=$h}};$g.Dispose();$b.Save("$out\$file");$b.Dispose()}}
New-Sheet 'portrety_' $por 3 2
New-Sheet 'bron_' $bron 4 3
New-Sheet 'przedmioty_' $prz 4 3
$map|Export-Csv "$PWD\arkusze.csv" -NoTypeInformation -Encoding UTF8
"portrety $($por.Count) bron $($bron.Count) przedmioty $($prz.Count) potwory(pominiete) $($pot.Count): $($pot -join ', ')"
$b=New-Object Drawing.Bitmap 1500,1120;$g=[Drawing.Graphics]::FromImage($b);$g.Clear([Drawing.Color]::Gray);$i=0;foreach($f in Get-ChildItem $out -Filter *.png){$m=[Drawing.Image]::FromFile($f.FullName);$g.DrawImage($m,($i%4)*375,[int][Math]::Floor($i/4)*255,370,247);$m.Dispose();$i++}
$i=0;foreach($n in 'sullivan','medusa'){foreach($k in 0..3){$m=[Drawing.Image]::FromFile("$src\icons__${n}_$k.png");$g.DrawImage($m,$i*180,860,$m.Width*2,$m.Height*2);$m.Dispose();$i++}}
$b.Save("$PWD\przeglad_arkuszy.png")
