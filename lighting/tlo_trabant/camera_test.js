const KL = require('../camera_lev.js');
const K = KL(__dirname + '/../dat_trabant/01__port_trabant.lev', __dirname + '/../tla/01__port_trabant.cfg', 1600, 640);
const c = [ -1046.07, 151.43 ], s = 42.5, A = [
    [ 'Wasilij', 8, 15, 995, 265 ], [ 'Sullivan', 7, 12, 770, 310 ], [ 'Owicz', 6, 10, 635, 345 ],
    [ 'beczka', 6, 17, 1160, 350 ]
];
const rot = (dx, dy, a) => [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
for (const sg of [1, -1])
    for (const h of [0, .5]) {
        console.log('obrot', sg * .03, 'pol', h);
        for (const [n, a, b, x, y] of A) {
            const r = rot((a + h) * s, (b + h) * s, sg * .03), p = K.proj([ c[0] + r[0], c[1] + r[1], -58 ]),
                  g = K.proj([ c[0] + r[0], c[1] + r[1], -58 + 130 ]);
            console.log(' ', n.padEnd(9), 'liczone', p.slice(0, 2).map(v => v.toFixed(0)).join(), 'na zrzucie',
                x + ',' + y, 'wzrost130 px', (p[1] - g[1]).toFixed(0));
        }
    }
console.log('spychacz kula', 0);
