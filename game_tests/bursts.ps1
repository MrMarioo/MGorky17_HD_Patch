# Usage: bursts.ps1 [-Min minutes] [-Ile frames] [-Co seconds]  bursts of full-rate screenshots into serie\ while the game is in the foreground
param([double]$Min=6,[int]$Ile=16,[int]$Co=5)
Add-Type -AssemblyName System.Drawing,System.Windows.Forms
Add-Type 'using System;using System.Runtime.InteropServices;public class S{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);[DllImport("user32.dll")]public static extern bool SetProcessDPIAware();}'
[void][S]::SetProcessDPIAware(); $d="$PSScriptRoot\serie"; New-Item -ItemType Directory -Force $d | Out-Null
$s=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $h=$s.Height; $w=[int]($h*4/3); $x=$s.X+[int](($s.Width-$w)/2)
$B=@(for($i=0;$i -lt $Ile;$i++){New-Object Drawing.Bitmap $w,$h,([Drawing.Imaging.PixelFormat]::Format32bppRgb)}); $G2=@($B | % {[Drawing.Graphics]::FromImage($_)})
$t=New-Object int[] $Ile; $end=(Get-Date).AddMinutes($Min); $n=0
while((Get-Date) -lt $end){ $p=Get-Process gorky17 -ErrorAction SilentlyContinue; if(!$p){break}
 [uint32]$id=0; [void][S]::GetWindowThreadProcessId([S]::GetForegroundWindow(),[ref]$id); if($p.Id -notcontains $id){Start-Sleep 1; continue}
 $c=[Diagnostics.Stopwatch]::StartNew(); $k=Get-Date -Format HHmmss
 for($i=0;$i -lt $Ile;$i++){ $t[$i]=$c.ElapsedMilliseconds; $G2[$i].CopyFromScreen($x,$s.Y,0,0,$B[$i].Size) }
 for($i=0;$i -lt $Ile;$i++){ $m=New-Object Drawing.Bitmap $B[$i],960,720; $m.Save(("$d\s{0}_{1:00}_{2:0000}ms.png" -f $k,$i,$t[$i])); $m.Dispose() }
 $n++; "$k seria $n, $($c.ElapsedMilliseconds) ms, ostatnia klatka $($t[$Ile-1]) ms"; Start-Sleep $Co }
"serii: $n"
