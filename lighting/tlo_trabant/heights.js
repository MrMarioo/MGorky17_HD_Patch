const Zb = require('../zbf.js'), KL = require('../camera_lev.js');
const q = Zb.load(__dirname + '/../tla/01__port_trabant.zbf'), {w, h, z} = q,
      K = KL(__dirname + '/../dat_trabant/01__port_trabant.lev', __dirname + '/../tla/01__port_trabant.cfg', w, h);
K.za = 66991;
K.zb = 69226;
const p = (x, y) => K.unproj(x, y, (z[y * w + x] - K.za) / K.zb);
for (const [n, x, y] of [[ 'lampa L', 10, 10 ], [ 'L ziemia', 60, 200 ], [ 'lampa S', 410, 18 ],
         [ 'S ziemia', 420, 200 ], [ 'lampa P', 1320, 10 ], [ 'mur P', 1240, 20 ], [ 'P ziemia', 1400, 200 ],
         [ 'mur czerw', 880, 30 ], [ 'mur dol', 900, 140 ], [ 'ziemia czerw', 900, 200 ], [ 'refl1', 650, 218 ],
         [ 'refl2', 734, 246 ], [ 'przed autem', 620, 330 ], [ 'droga', 900, 350 ], [ 'plyta', 1100, 400 ],
         [ 'dol', 1100, 560 ], [ 'dach', 780, 110 ]])
    console.log(n.padEnd(14), x, y, 'zbf', z[y * w + x], p(x, y).map(v => v.toFixed(0)).join(' '));
for (const [x, y] of [[ 10, 10 ], [ 410, 18 ], [ 1320, 10 ], [ 880, 30 ]])
    console.log('promien', x, y,
        [ 0, 50, 100, 150, 200 ]
            .map(H => {
                const a = K.unproj(x, y, -1), b = K.unproj(x, y, -2), t = (H - a[2]) / (b[2] - a[2]);
                return H + ':' + a.map((v, i) => (v + (b[i] - v) * t).toFixed(0)).join(',');
            })
            .join(' | '));
