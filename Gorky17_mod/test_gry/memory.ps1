param([string]$Name = 'gorky17', [int]$ProcId = 0, [double]$Every = 5, [string]$Out = '', [int]$MaxSec = 14400)
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Vm {
    [StructLayout(LayoutKind.Sequential)]
    public struct Mbi { public ulong Base, AllocBase; public uint AllocProtect, Pad1; public ulong Size; public uint State, Protect, Type, Pad2; }
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll")] static extern IntPtr VirtualQueryEx(IntPtr h, IntPtr addr, out Mbi b, IntPtr len);
    [DllImport("kernel32.dll")] static extern bool ReadProcessMemory(IntPtr h, IntPtr addr, byte[] b, IntPtr len, out IntPtr n);
    // The game's own counters of loaded textures: bytes at 0x54b094, count at 0x54b098.
    public static int[] Tex(int pid) {
        IntPtr h = OpenProcess(0x0410, false, pid), n; byte[] b = new byte[8];
        if (h == IntPtr.Zero) return null;
        bool ok = ReadProcessMemory(h, (IntPtr)0x54b094, b, (IntPtr)8, out n); CloseHandle(h);
        return ok ? new int[] { BitConverter.ToInt32(b, 0), BitConverter.ToInt32(b, 4) } : null;
    }
    public static double[] Read(int pid, ulong lim) {
        IntPtr h = OpenProcess(0x0400, false, pid);
        if (h == IntPtr.Zero) return null;
        double free = 0, big = 0, priv = 0, map = 0, img = 0, high = 0; ulong p = 0x10000; Mbi b;
        IntPtr len = (IntPtr)Marshal.SizeOf(typeof(Mbi));
        while (p < lim && VirtualQueryEx(h, (IntPtr)(long)p, out b, len) != IntPtr.Zero && b.Size > 0) {
            ulong end = Math.Min(b.Base + b.Size, lim); double mb = (end - p) / 1048576.0;
            if (b.State == 0x10000) { free += mb; if (mb > big) big = mb; }
            else { if (end > 0x80000000UL) high += (end - Math.Max(p, 0x80000000UL)) / 1048576.0; if (b.Type == 0x20000) priv += mb; else if (b.Type == 0x40000) map += mb; else img += mb; }
            p = b.Base + b.Size;
        }
        CloseHandle(h);
        return new double[] { free, big, priv, map, img, high };
    }
}
'@
$inv = [Globalization.CultureInfo]::InvariantCulture
$t0 = Get-Date
while (((Get-Date) - $t0).TotalSeconds -lt $MaxSec) {
    if ($ProcId) { $q = Get-Process -Id $ProcId -ErrorAction SilentlyContinue } else { $q = Get-Process -Name $Name -ErrorAction SilentlyContinue | Sort-Object PrivateMemorySize64 -Descending | Select-Object -First 1 }
    if (-not $q) { if ($ProcId -or $seen) { break }; Start-Sleep -Milliseconds 200; continue }
    $seen = $true
    if (-not $lim) {
        $lim = [uint64]0x7FFE0000
        try { $e = [IO.File]::ReadAllBytes($q.Path); $c = [BitConverter]::ToUInt16($e, [BitConverter]::ToInt32($e, 0x3c) + 22); if ($c -band 0x20) { $lim = [uint64]4294901760 } } catch { }
    }
    $r = [Vm]::Read($q.Id, $lim)
    if ($r) {
        $line = [string]::Format($inv, '{0:HH:mm:ss.f} free {1:F0} largest {2:F0} private {3:F0} mapped {4:F0} image {5:F0} above2g {6:F0}', (Get-Date), $r[0], $r[1], $r[2], $r[3], $r[4], $r[5])
        if ($q.ProcessName -eq 'gorky17') { $x = [Vm]::Tex($q.Id); if ($x) { $line += [string]::Format($inv, ' textures {0} texMB {1:F0}', $x[1], ($x[0] / 1048576.0)) } }
        if ($Out) { [IO.File]::AppendAllText($Out, $line + "`r`n") } else { $line }
    }
    Start-Sleep -Milliseconds ([int]($Every * 1000))
}
