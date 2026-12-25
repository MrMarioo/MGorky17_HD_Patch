const KL = require('../../lighting/camera_lev.js'), D = __dirname + '/../../lighting/';
const K = KL(D + 'dat_trabant/01__port_trabant.lev', D + 'tla/01__port_trabant.cfg', 1600, 640);
const a = -.03, s = 42.5, R = [];
for (let r = 0; r < 25; r++)
    for (let c = 0; c < 16; c++) {
        const q = [ [ 0, 0 ], [ 1, 0 ], [ 1, 1 ], [ 0, 1 ] ].map(([ i, j ]) => {
            const x = (c + i) * s, y = (r + j) * s, p = K.proj([
                -1046.07 + x * Math.cos(a) - y * Math.sin(a), 151.43 + x * Math.sin(a) + y * Math.cos(a), -58
            ]);
            return [ p[0], p[1], -p[2] ];
        });
        if (q.every(p => p[2] > .05))
            R.push('{' + q.map(p => '{' + p.map(v => v.toFixed(5) + 'f').join() + '}').join() + '}');
    }
require('fs').writeFileSync(__dirname + '/data.h', 'static const float T[][4][3] = {' + R.join(',\n') + '};\n');
console.log('pol', R.length);
