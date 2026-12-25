// node grid_view.js model.obj texture.png out_prefix  -> <prefix>_g.png: front, left side, back, right side with world-coordinate grid (y up)
const cp = require('child_process'), fs = require('fs');
const [o, t, p] = process.argv.slice(2);
const lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ];
for (const l of fs.readFileSync(o, 'utf8').split('\n'))
    if (l[0] === 'v' && l[1] === ' ') {
        const v = l.split(' ').slice(1).map(Number);
        v.forEach((x, k) => {
            lo[k] = Math.min(lo[k], x);
            hi[k] = Math.max(hi[k], x);
        });
    }
const c = lo.map((l, k) => (l + hi[k]) / 2), r = Math.max(...hi.map((h, k) => h - lo[k])) * .55;
console.log('bbox', lo.map(x => x.toFixed(3)).join(), hi.map(x => x.toFixed(3)).join());
cp.execFileSync('node',
    [
        __dirname + '/obj_preview_tex.js', p + '_r.png', t, o, '--grid6', '--cams',
        '0,0,0,0;1.570796,0,0,1;3.141593,0,1,0;-1.570796,0,1,1'
    ],
    {env : {...process.env, ZOOM : '1'}});
const e = Math.pow(10, Math.floor(Math.log10(r))), st = e * (r / e > 4 ? 1 : .2), n = Math.ceil(r * 1.1 / st),
      k = 900 * .48 / r;
fs.writeFileSync(p + '_r.ps1',
    `Add-Type -AssemblyName System.Drawing
$i=[Drawing.Image]::FromFile('${
        p}_r.png');$b=New-Object Drawing.Bitmap 1800,1800;$g=[Drawing.Graphics]::FromImage($b);$g.InterpolationMode='HighQualityBicubic'
$g.DrawImage($i,(New-Object Drawing.Rectangle 0,0,1800,1800),0,0,1200,1200,[Drawing.GraphicsUnit]::Pixel);$f=New-Object Drawing.Font 'Consolas',11
$p1=New-Object Drawing.Pen ([Drawing.Color]::FromArgb(110,255,255,255))
foreach($q in @(@(0,0,${c[0]},1),@(900,0,${c[2]},-1),@(0,900,${c[0]},-1),@(900,900,${
        c[2]},1))){$m0=[math]::Round($q[2]/${st});for($m=$m0-${n};$m -le $m0+${n};$m++){$w=$m*${
        st};$x=450+($w-$q[2])*$q[3]*${
        k};if($x -ge 0 -and $x -le 900){$g.DrawLine($p1,[single]($q[0]+$x),$q[1],[single]($q[0]+$x),($q[1]+900));$g.DrawString($w.ToString('0.##'),$f,[Drawing.Brushes]::Yellow,[single]($q[0]+$x),($q[1]+2))}}
$m0=[math]::Round((${c[1]})/${st});for($m=$m0-${n};$m -le $m0+${n};$m++){$w=$m*${st};$y=450-($w-(${c[1]}))*${
        k};if($y -ge 0 -and $y -le 900){$g.DrawLine($p1,$q[0],[single]($q[1]+$y),($q[0]+900),[single]($q[1]+$y));$g.DrawString($w.ToString('0.##'),$f,[Drawing.Brushes]::Cyan,$q[0]+2,[single]($q[1]+$y))}}}
$b.Save('${p}_g.png')`);
cp.execFileSync('powershell', [ '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', p + '_r.ps1' ]);
