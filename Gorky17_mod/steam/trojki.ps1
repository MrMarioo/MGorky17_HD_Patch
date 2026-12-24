Add-Type -AssemblyName System.Drawing
$inv=[Globalization.CultureInfo]::InvariantCulture;$zest=@(@('sfinks','garcia','rc28'),@('stinger','hound','mutant'),@('judge','cutter','incubus'));$n=@{sfinks='SPHINX';garcia='GARCIA';judge='JUDGE';mutant='SINGING MUTANT';stinger='STINGER';hound='HOUND';cutter='CUTTER PILL';rc28='RC28';incubus='INCUBUS'}
$c=New-Object Drawing.StringFormat;$c.Alignment='Center';$px=[Drawing.GraphicsUnit]::Pixel;$fb=New-Object Drawing.Font 'Segoe UI Semibold',32,([Drawing.FontStyle]::Regular),$px;$fn=New-Object Drawing.Font 'Segoe UI Semibold',24,([Drawing.FontStyle]::Regular),$px;$fs=New-Object Drawing.Font 'Segoe UI',19,([Drawing.FontStyle]::Regular),$px
$W=[Drawing.Brushes]::White;$sz=New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(170,175,180));$zl=New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(226,178,92));$pen=New-Object Drawing.Pen ([Drawing.Color]::FromArgb(75,80,86)),2
$jpg=[Drawing.Imaging.ImageCodecInfo]::GetImageEncoders()|?{$_.MimeType -eq 'image/jpeg'};$ep=New-Object Drawing.Imaging.EncoderParameters 1;$ep.Param[0]=New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality),([long]94)
$nr=1;foreach($z in $zest){$r=New-Object Drawing.Bitmap 1920,1080;$g=[Drawing.Graphics]::FromImage($r);$g.TextRenderingHint='AntiAlias';$g.InterpolationMode='HighQualityBicubic'
 for($i=0;$i -lt 3;$i++){$m=New-Object Drawing.Bitmap "$PSScriptRoot\plaskie\$($z[$i]).png";if($i -eq 0){$g.Clear($m.GetPixel(2,2))}
  $j=Get-Content "$PSScriptRoot\plaskie\$($z[$i]).json" -Raw|ConvertFrom-Json;$x=640*$i
  foreach($q in 0,1){$y=540*$q;$g.DrawImage($m,(New-Object Drawing.Rectangle ($x+70),($y+52),500,436),(New-Object Drawing.Rectangle (960*$q),125,960,837),$px)
   $d=$j.PSObject.Properties["$q"].Value;$t=@($d.tex -split ' \+ '|Sort-Object {[int]($_ -split 'x')[0]} -Descending)[0]
   $g.DrawString(([int]$d.tr).ToString('N0',$inv)+' triangles  |  '+$t+' texture',$fs,$(if($q){$W}else{$sz}),($x+320),($y+500),$c)
   $g.DrawString($n[$z[$i]],$fn,$W,($x+320),($y+16),$c)};$m.Dispose()}
 $g.DrawLine($pen,0,540,1920,540);$g.DrawString('BEFORE',$fb,$sz,24,10);$g.DrawString('AFTER',$fb,$zl,24,550);$g.Dispose();$r.Save("$PSScriptRoot\gotowe_3x3\before_after_$nr.jpg",$jpg,$ep);$r.Dispose();$nr++}
