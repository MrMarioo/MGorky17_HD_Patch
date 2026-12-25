# Builds bg.raw (640x480 RGB565) and panel.raw (640x480 RGB565, 0xF81F = not covered) for test.exe
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing @'
using System;using System.Drawing;using System.Drawing.Imaging;using System.IO;
public static class Dane{
 static int[] Px(Bitmap b){var d=b.LockBits(new Rectangle(0,0,b.Width,b.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);var r=new int[b.Width*b.Height];System.Runtime.InteropServices.Marshal.Copy(d.Scan0,r,0,r.Length);b.UnlockBits(d);return r;}
 static ushort C(int c){return (ushort)(((c>>19)&31)<<11|((c>>10)&63)<<5|((c>>3)&31));}
 public static void Bg(string f,int sx,int sy,string o){using(var b=new Bitmap(f)){var p=Px(b);using(var w=new BinaryWriter(File.Create(o)))for(int y=0;y<480;y++)for(int x=0;x<640;x++)w.Write(C(p[(y+sy)*b.Width+x+sx]));}}
 public static void Panel(string f,string o){using(var b=new Bitmap(f)){var p=Px(b);int[] X={0,78,184,262,518,640},T={429,412,429,412,429};using(var w=new BinaryWriter(File.Create(o)))for(int y=0;y<480;y++)for(int x=0;x<640;x++){int k=0;while(x>=X[k+1])k++;int c=p[(y*3+1)*b.Width+320+x*3+1];bool t=x>=335&&x<422&&y>=394&&y<409&&((c>>16)&255)>200&&(c&255)>200;w.Write(y>=T[k]||t?C(c):(ushort)0xF81F);}}}
}
'@
$r = Split-Path (Split-Path (Split-Path $PSScriptRoot))
[Dane]::Bg("$r\lighting\plansze_portu\01__port_truck.jpg", 160, 120, "$PSScriptRoot\bg.raw")
[Dane]::Panel("$r\game_tests\zrzuty\z0003_002429.jpg", "$PSScriptRoot\panel.raw")
