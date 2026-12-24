# Zrzut co 4 s, TYLKO gdy na wierzchu jest gorky17. Pliki zostaja na tym komputerze.
Add-Type -AssemblyName System.Drawing,System.Windows.Forms
Add-Type 'using System;using System.Runtime.InteropServices;public class W{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);[DllImport("user32.dll")]public static extern bool SetProcessDPIAware();}'
[void][W]::SetProcessDPIAware(); $d="$PSScriptRoot\zrzuty"; $byla=$false; $end=(Get-Date).AddMinutes(60); $i=0
while((Get-Date) -lt $end){ $p=Get-Process gorky17 -ErrorAction SilentlyContinue; if($p){$byla=$true; [uint32]$id=0; [void][W]::GetWindowThreadProcessId([W]::GetForegroundWindow(),[ref]$id)
 if($p.Id -contains $id){ try{ $s=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $b=New-Object Drawing.Bitmap $s.Width,$s.Height; $g=[Drawing.Graphics]::FromImage($b); $g.CopyFromScreen($s.Location,[Drawing.Point]::Empty,$s.Size); $g.Dispose(); $b.Save(("$d\z{0:0000}_{1}.jpg" -f $i,(Get-Date -Format HHmmss)),[Drawing.Imaging.ImageFormat]::Jpeg); $b.Dispose(); $i++ }catch{} } } elseif($byla){break}; Start-Sleep 4 }
"zrzutow: $i"
