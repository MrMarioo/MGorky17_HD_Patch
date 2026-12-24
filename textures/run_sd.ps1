# Stable Diffusion 1.5 (Realistic Vision 6) + ControlNet Tile przez stable-diffusion.cpp (Vulkan).
# Wejscie: tekstury po UltraSharp x4 (1024 px). ControlNet Tile trzyma uklad atlasu, img2img (strength) dorysowuje detal.
param(
  [string[]]$Names = @('haund','sfinks'),
  [double]$Strength = 0.4,          # ile wolno zmienic (0.3 = delikatnie, 0.5 = mocno)
  [double]$Control = 0.9,           # jak mocno trzymac sie oryginalu
  [int]$Steps = 25,
  [double]$Cfg = 6,
  [int]$Seed = 17,
  [string]$Out = (Join-Path $PSScriptRoot 'out'),
  [string]$In = 'C:\Users\Mario\Documents\Gorky17_postacie\postacie_hd\US_512',
  [string]$Backend = 'cpu'
)
$sd = Join-Path $PSScriptRoot 'sd\sd-cli.exe'; $m = Join-Path $PSScriptRoot 'models'
New-Item -ItemType Directory -Force $Out | Out-Null
$prompt = 'highly detailed game texture, realistic materials, sharp fine surface detail, worn and dirty, gritty post-apocalyptic, crisp, high quality'
$neg = 'blurry, smooth, plastic, text, watermark, logo, letters, frame, border, cartoon, painting, lowres, jpeg artifacts'
foreach ($n in $Names) {
  $src = Join-Path $In "$n.png"; $dst = Join-Path $Out "$n.png"
  Add-Type -AssemblyName System.Drawing; $img = [System.Drawing.Image]::FromFile($src); $w = $img.Width; $h = $img.Height; $img.Dispose()
  $t = Get-Date
  & $sd -m "$m\rv6.safetensors" --vae "$m\vae.safetensors" --control-net "$m\tile.safetensors" `
    --control-image $src --control-strength $Control -i $src --strength $Strength `
    -p $prompt -n $neg --cfg-scale $Cfg --steps $Steps --sampling-method dpm++2m --scheduler karras -s $Seed `
    -W $w -H $h --vae-tiling --backend $Backend -o $dst 2>&1 | Select-String -Pattern 'error|fail|generate|completed' | Select-Object -Last 3
  "{0}: {1:n0} s -> {2}" -f $n, ((Get-Date) - $t).TotalSeconds, (Test-Path $dst)
}
