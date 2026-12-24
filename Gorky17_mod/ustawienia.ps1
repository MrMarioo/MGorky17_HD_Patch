# Gorky 17 HD mod - okno ustawien grafiki (zapisuje dgVoodoo.conf w folderze gry).
param([string]$Game = "D:\Steam\steamapps\common\Gorky 17", [switch]$Test)
$ErrorActionPreference = 'Stop'
Add-Type -Name Dpi -Namespace W -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
[W.Dpi]::SetProcessDPIAware() | Out-Null
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$conf = Join-Path $Game 'dgVoodoo.conf'
if (-not (Test-Path $conf)) { [System.Windows.Forms.MessageBox]::Show("Nie znaleziono $conf.`nNajpierw zainstaluj mod (zainstaluj.ps1).", 'Gorky 17 HD') | Out-Null; exit 1 }
$lines = [System.Collections.Generic.List[string]](Get-Content $conf)

function Get-Conf([string]$sec, [string]$key) {
  $in = $false
  foreach ($l in $lines) {
    if ($l -match '^\[(.+)\]') { $in = ($matches[1] -eq $sec); continue }
    if ($in -and $l -match "^\s*$([regex]::Escape($key))\s*=\s*(.*)$") { return $matches[1].Trim() }
  }
  return $null
}
function Set-Conf([string]$sec, [string]$key, [string]$val) {
  $in = $false
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '^\[(.+)\]') { $in = ($matches[1] -eq $sec); continue }
    if ($in -and $lines[$i] -match "^(\s*$([regex]::Escape($key))\s*=)") { $lines[$i] = "$($matches[1]) $val"; return }
  }
  throw "Brak klucza [$sec] $key w dgVoodoo.conf"
}

# ---- monitory ----
# Windows-owe ekrany + rozdzielczosci zglaszane przez karty graficzne (gdy np. duzy monitor nie jest widoczny w tej sesji)
$screens = [System.Windows.Forms.Screen]::AllScreens
$mons = New-Object System.Collections.Generic.List[object]
for ($i = 0; $i -lt $screens.Count; $i++) { $s = $screens[$i]
  $mons.Add([pscustomobject]@{ Label = "Monitor $($i+1): $($s.Bounds.Width)x$($s.Bounds.Height)$(if ($s.Primary) {' (glowny)'})"; W = $s.Bounds.Width; H = $s.Bounds.Height; Out = "$($i+1)"; Primary = $s.Primary }) }
foreach ($vc in Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue) {
  $w = [int]$vc.CurrentHorizontalResolution; $h = [int]$vc.CurrentVerticalResolution
  if ($w -gt 0 -and -not ($mons | Where-Object { $_.W -eq $w -and $_.H -eq $h })) {
    $mons.Add([pscustomobject]@{ Label = "$($vc.Name): ${w}x${h}"; W = $w; H = $h; Out = 'default'; Primary = $false }) }
}
$big = $mons | Sort-Object { $_.W * $_.H } -Descending | Select-Object -First 1
$prim = ($mons | Where-Object Primary | Select-Object -First 1); if (-not $prim) { $prim = $big }

# ---- opcje ----
$scaleOpts = [ordered]@{
  'Dopasuj do ekranu, zachowaj 4:3 (pasy po bokach) - zalecane' = 'stretched_ar'
  'Wysrodkuj, zachowaj 4:3 (bez rozciagania ponad render)'      = 'centered_ar'
  'Bez skalowania 1:1 (maly obraz na srodku)'                     = 'centered'
  'Rozciagnij na caly ekran (znieksztalca obraz)'                 = 'stretched'
  '4:3 z efektem monitora CRT'                                    = 'stretched_ar_crt'
}
$aaOpts = [ordered]@{ 'Wylaczony' = 'off'; '2x' = '2x'; '4x' = '4x'; '8x (RTX)' = '8x' }
$filtOpts = [ordered]@{ 'Jak gra (oryginalne)' = 'appdriven'; 'Dwuliniowe' = 'bilinear'; 'Trojliniowe' = 'trilinear'; 'Anizotropowe 8x' = '8'; 'Anizotropowe 16x (zalecane)' = '16' }

function Get-ResOpts($scr) {
  $o = [ordered]@{}
  $kmax = [Math]::Max(1, [Math]::Floor([Math]::Min($scr.H / 480, $scr.W / 640)))
  $o["Automatycznie: najwieksza pasujaca ($($kmax)x = $(640*$kmax)x$(480*$kmax))"] = 'max_isf'
  for ($k = 2; $k -le [Math]::Max(2, $kmax + 1); $k++) {
    $note = if ($k -eq $kmax) { ' - pelna wysokosc ekranu' } elseif ($k -gt $kmax) { ' - wieksza niz ekran (supersampling)' } else { '' }
    $o["${k}x = $(640*$k)x$(480*$k)$note"] = "${k}x"
  }
  $o['Oryginalna 640x480'] = 'unforced'
  $o['Wlasna...'] = 'custom'
  return $o
}

# ---- okno ----
$f = New-Object System.Windows.Forms.Form
$f.Text = 'Gorky 17 HD - ustawienia grafiki'; $f.StartPosition = 'CenterScreen'; $f.FormBorderStyle = 'FixedDialog'; $f.MaximizeBox = $false
$f.Font = New-Object System.Drawing.Font 'Segoe UI', 10; $f.AutoScaleMode = 'Dpi'; $f.ClientSize = New-Object System.Drawing.Size 640, 470
$y = 16
function Add-Row([string]$label, $ctrl) {
  $l = New-Object System.Windows.Forms.Label; $l.Text = $label; $l.Location = "16,$($script:y)"; $l.Size = '190,26'; $f.Controls.Add($l)
  $ctrl.Location = "210,$($script:y - 3)"; $ctrl.Width = 410; $f.Controls.Add($ctrl); $script:y += 38
}
function New-Combo($items) { $c = New-Object System.Windows.Forms.ComboBox; $c.DropDownStyle = 'DropDownList'; $items | ForEach-Object { [void]$c.Items.Add($_) }; $c }
function Select-ByValue($combo, $map, $val, $fallback) {
  $keys = @($map.Keys); $i = [Array]::IndexOf(@($map.Values), $val); if ($i -lt 0) { $i = [Array]::IndexOf($keys, $fallback) }; if ($i -lt 0) { $i = 0 }; $combo.SelectedIndex = $i
}

# monitor
$cbMon = New-Combo (@("Domyslny (opcje rozdzielczosci wg $($big.W)x$($big.H))") + @($mons | ForEach-Object Label))
$fso = Get-Conf 'General' 'FullScreenOutput'; $mi = -1; for ($i = 0; $i -lt $mons.Count; $i++) { if ($mons[$i].Out -eq $fso) { $mi = $i; break } }
$cbMon.SelectedIndex = if ($fso -ne 'default' -and $mi -ge 0) { $mi + 1 } else { 0 }
Add-Row 'Monitor:' $cbMon

# tryb
$cbMode = New-Combo @('Pelny ekran', 'Okno'); $cbMode.SelectedIndex = if ((Get-Conf 'General' 'FullScreenMode') -eq 'false') { 1 } else { 0 }
Add-Row 'Tryb:' $cbMode

# rozdzielczosc
$cbRes = New-Combo @(); Add-Row 'Rozdzielczosc renderu:' $cbRes
$tbW = New-Object System.Windows.Forms.TextBox; $tbH = New-Object System.Windows.Forms.TextBox
$lx = New-Object System.Windows.Forms.Label; $lx.Text = 'x'; $lx.AutoSize = $true
$tbW.Location = "210,$($y - 3)"; $tbW.Width = 80; $lx.Location = "296,$y"; $tbH.Location = "312,$($y - 3)"; $tbH.Width = 80
$lc = New-Object System.Windows.Forms.Label; $lc.Text = 'wlasna (np. 1920 x 1440):'; $lc.Location = "16,$y"; $lc.Size = '190,26'
$f.Controls.AddRange(@($lc, $tbW, $lx, $tbH)); $y += 38
$resMap = $null
function Update-Res {
  $scr = if ($cbMon.SelectedIndex -gt 0) { $mons[$cbMon.SelectedIndex - 1] } else { $big }
  $script:resMap = Get-ResOpts $scr; $cur = if ($cbRes.SelectedIndex -ge 0) { @($script:resMap.Values)[0] } else { $null }
  $cbRes.Items.Clear(); $script:resMap.Keys | ForEach-Object { [void]$cbRes.Items.Add($_) }
  $r = Get-Conf 'DirectX' 'Resolution'
  if ($r -match 'h:\s*(\d+),\s*v:\s*(\d+)') { $tbW.Text = $matches[1]; $tbH.Text = $matches[2]; $r = 'custom' }
  Select-ByValue $cbRes $script:resMap $r '' ; Update-Custom
}
function Update-Custom { $on = (@($script:resMap.Values)[$cbRes.SelectedIndex] -eq 'custom'); $tbW.Enabled = $on; $tbH.Enabled = $on }
$cbRes.add_SelectedIndexChanged({ Update-Custom })

# skalowanie
$cbScale = New-Combo $scaleOpts.Keys; Select-ByValue $cbScale $scaleOpts (Get-Conf 'General' 'ScalingMode') ''; Add-Row 'Skalowanie:' $cbScale
$cbAA = New-Combo $aaOpts.Keys; Select-ByValue $cbAA $aaOpts (Get-Conf 'DirectX' 'Antialiasing') '4x'; Add-Row 'Antyaliasing:' $cbAA
$cbFilt = New-Combo $filtOpts.Keys; Select-ByValue $cbFilt $filtOpts (Get-Conf 'DirectX' 'Filtering') ''; Add-Row 'Filtrowanie tekstur:' $cbFilt
$chVs = New-Object System.Windows.Forms.CheckBox; $chVs.Text = 'Synchronizacja pionowa (VSync)'; $chVs.Checked = ((Get-Conf 'DirectX' 'ForceVerticalSync') -eq 'true'); Add-Row '' $chVs
$ch2d = New-Object System.Windows.Forms.CheckBox; $ch2d.Text = 'Wygladzaj tla 2D przy skalowaniu (miekkie, bez pikseli)'; $ch2d.Checked = ((Get-Conf 'DirectX' 'Bilinear2DOperations') -eq 'true'); Add-Row '' $ch2d

$cbMon.add_SelectedIndexChanged({ Update-Res }); Update-Res

$info = New-Object System.Windows.Forms.Label; $info.Location = "16,$y"; $info.Size = '610,44'; $info.ForeColor = [System.Drawing.Color]::DimGray
$info.Text = 'Gra jest w 4:3 - na szerokim monitorze najlepiej wyglada "Dopasuj do ekranu, zachowaj 4:3" z rozdzielczoscia pelnej wysokosci ekranu.'
$f.Controls.Add($info); $y += 54

function Save-Settings {
  $resVal = @($resMap.Values)[$cbRes.SelectedIndex]
  if ($resVal -eq 'custom') {
    $w = 0; $h = 0
    if (-not ([int]::TryParse($tbW.Text, [ref]$w) -and [int]::TryParse($tbH.Text, [ref]$h)) -or $w -lt 640 -or $h -lt 480) {
      [System.Windows.Forms.MessageBox]::Show('Wpisz wlasna rozdzielczosc, minimum 640 x 480.', 'Gorky 17 HD') | Out-Null; return $false }
    $resVal = "h:$w, v:$h"
  }
  Set-Conf 'General' 'FullScreenOutput' $(if ($cbMon.SelectedIndex -gt 0) { $mons[$cbMon.SelectedIndex - 1].Out } else { 'default' })
  Set-Conf 'General' 'FullScreenMode' $(if ($cbMode.SelectedIndex -eq 0) { 'true' } else { 'false' })
  Set-Conf 'General' 'ScalingMode' @($scaleOpts.Values)[$cbScale.SelectedIndex]
  Set-Conf 'DirectX' 'Resolution' $resVal
  Set-Conf 'DirectX' 'Antialiasing' @($aaOpts.Values)[$cbAA.SelectedIndex]
  Set-Conf 'DirectX' 'Filtering' @($filtOpts.Values)[$cbFilt.SelectedIndex]
  Set-Conf 'DirectX' 'ForceVerticalSync' $(if ($chVs.Checked) { 'true' } else { 'false' })
  Set-Conf 'DirectX' 'Bilinear2DOperations' $(if ($ch2d.Checked) { 'true' } else { 'false' })
  Set-Conf 'DirectX' 'VRAM' '2048'
  Set-Content -Path $conf -Value $lines -Encoding ASCII
  return $true
}

$bSave = New-Object System.Windows.Forms.Button; $bSave.Text = 'Zapisz'; $bSave.Size = '140,36'; $bSave.Location = "330,$y"
$bPlay = New-Object System.Windows.Forms.Button; $bPlay.Text = 'Zapisz i graj'; $bPlay.Size = '140,36'; $bPlay.Location = "480,$y"
$bSave.add_Click({ if (Save-Settings) { [System.Windows.Forms.MessageBox]::Show('Zapisano.', 'Gorky 17 HD') | Out-Null } })
$bPlay.add_Click({ if (Save-Settings) { Start-Process 'steam://rungameid/253920'; $f.Close() } })
$f.Controls.AddRange(@($bSave, $bPlay)); $f.AcceptButton = $bPlay
$f.ClientSize = New-Object System.Drawing.Size 640, ($y + 52)
if ($Test) { "monitory: " + (($mons | ForEach-Object Label) -join ' | '); "rozdzielczosci: " + (@($resMap.Keys) -join ' | '); "zapis: " + (Save-Settings); return }
[void]$f.ShowDialog()
