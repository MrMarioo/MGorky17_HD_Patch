Add-Type 'using System;using System.Runtime.InteropServices;public class W{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);}'
$p=[uint32]0;[void][W]::GetWindowThreadProcessId([W]::GetForegroundWindow(),[ref]$p);$n=(Get-Process -Id $p).ProcessName
if($n -like 'gorky17*'){'GRA NA WIERZCHU, nie otwieram'}else{Start-Process 'C:\Users\Mario\Documents\Gorky17_mod\ikony\hd\ikony_ostre_przed_po.png';'otwarte'}
