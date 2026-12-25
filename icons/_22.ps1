Add-Type -AssemblyName System.Drawing
$P='C:\Users\Mario\Documents\gorky17_main_mod_folder\textures\postacie\postacie_hd';$n='3d_hp automat b bal barierka beczka denat duza_rura inv menu_a menu_b menu_c menu_d neddle2 rc-28w skrzynia skrzynia2 skrzynia3 trup1 trupiarka trup_wyzarty wanna'.Split(' ')
$b=New-Object Drawing.Bitmap 1980,1320;$g=[Drawing.Graphics]::FromImage($b);$g.Clear([Drawing.Color]::FromArgb(40,40,40));$g.InterpolationMode='HighQualityBicubic';$f=New-Object Drawing.Font 'Arial',11
$i=0;foreach($x in $n){$c=$i%11;$r=[int][Math]::Floor($i/11);foreach($k in 0,1){$s=@("$P\US_orig\$x.png","$P\US_2K\$x.png")[$k];$y=$r*660+$k*320+20;if(Test-Path $s){$m=[Drawing.Image]::FromFile($s);$h=[int](176*$m.Height/$m.Width);$g.DrawImage($m,$c*180,$y+20,176,$h);$g.DrawString("$x $(@('PRZED','PO')[$k]) $($m.Width)x$($m.Height)",$f,[Drawing.Brushes]::Yellow,$c*180,$y);$m.Dispose()}else{$g.DrawString("$x brak",$f,[Drawing.Brushes]::Red,$c*180,$y)}};$i++}
$b.Save("$PWD\tekstury22.png")
