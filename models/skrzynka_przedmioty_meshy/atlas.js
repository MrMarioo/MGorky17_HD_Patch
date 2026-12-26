// node atlas.js DIR out.png : cuts boards out of the views made by wypal.js and lays them out as the panels of uklad.js
const {W, D, PAD, LIP, PANELS, brace} = require('./uklad.js'), {readPng, save, sample} = require('./obraz.js');
const [dir, out] = process.argv.slice(2),
            V = Object.fromEntries([ 'front', 'back', 'left', 'right', 'lidin', 'lidout', 'edge', 'edgeR' ].map(
                n => [n, readPng(`${dir}/w_${n}.png`)]));
const lerp = (a, b, t) => a + (b - a) * t, luma = c => .299 * c[0] + .587 * c[1] + .114 * c[2];
// a board cut straight from a view: rectangle x0,y0,x1,y1
const rect = (view, r, o = {}) => (a, b) =>
    sample(V[view], lerp(r[0], r[2], o.fx ? 1 - a : a), lerp(r[1], r[3], o.fy ? 1 - b : b));
// a slanted board: upper and lower edge as lines through two points, used between x0 and x1
const slant = (view, up, low, x0, x1) => {
    const y = (l, x) => l[1] + (x - l[0]) * (l[3] - l[1]) / (l[2] - l[0]);
    return o => (a, b) => {
        const x = lerp(x0, x1, o.fx ? 1 - a : a);
        return sample(V[view], x, lerp(y(up, x), y(low, x), .03 + .94 * (o.fy ? 1 - b : b)));
    };
};
// braces lying on top of the other one, so nothing covers them
const S = {
    front : slant('front', [ 169, 657, 1662, 144 ], [ 537, 657, 2050, 154 ], 545, 1655),
    back : slant('back', [ 169, 660, 1687, 131 ], [ 537, 657, 2062, 141 ], 545, 1680),
    right : slant('right', [ 150, 604, 1046, 136 ], [ 283, 657, 1177, 200 ], 290, 1040),
    left : slant('left', [ 275, 132, 1177, 602 ], [ 150, 194, 1050, 661 ], 282, 1042),
    lidin : slant('lidin', [ 206, 1481, 1875, 206 ], [ 400, 1544, 2094, 237 ], 410, 1860),
    lidout : slant('lidout', [ 200, 1431, 1900, 191 ], [ 356, 1521, 2069, 259 ], 365, 1890)
};
// dark planks from the places the braces leave free, all brought to one brightness
const FREE = [
    [ 'lidout', [ 700, 205, 1590, 390 ] ], [ 'lidout', [ 660, 1335, 1590, 1510 ] ],
    [ 'lidin', [ 700, 205, 1540, 385 ] ], [ 'lidin', [ 640, 1345, 1620, 1515 ] ], [ 'lidout', [ 200, 700, 755, 842 ] ],
    [ 'lidout', [ 200, 848, 755, 990 ] ], [ 'lidout', [ 1490, 700, 2040, 842 ] ],
    [ 'lidout', [ 1490, 848, 2040, 990 ] ], [ 'lidin', [ 180, 725, 755, 865 ] ], [ 'lidin', [ 180, 870, 755, 1010 ] ],
    [ 'lidin', [ 1500, 725, 2075, 865 ] ], [ 'lidin', [ 1500, 870, 2075, 1010 ] ]
];
const mean = FREE.map(([ v, r ]) => {
    let s = 0;
    for (let i = 0; i < 40; i++)
        for (let j = 0; j < 40; j++)
            s += luma(rect(v, r)((i + .5) / 40, (j + .5) / 40));
    return s / 1600;
});
const MEAN = mean.reduce((a, b) => a + b) / mean.length;
const plank = (n, flip, k = 1) => {
    const f = rect(...FREE[n], {fx : flip & 1, fy : flip & 2}), e = MEAN / mean[n] * k;
    return (a, b) => f(a, b).map(x => x * e);
};

const B = {
    lidout : {
        top : rect('lidout', [ 24, 14, 2232, 178 ]),
        low : rect('lidout', [ 24, 1550, 2232, 1692 ]),
        left : rect('lidout', [ 10, 190, 172, 1530 ]),
        right : rect('lidout', [ 2075, 190, 2240, 1530 ]),
        over : S.lidout({}),
        under : S.lidin({fx : 1}),
        planks : [ plank(0, 0), plank(4, 0, .94), plank(3, 1, 1.04), plank(7, 0), plank(9, 2, .92), plank(1, 0, 1.03) ]
    },
    lidin : {
        top : rect('lidin', [ 20, 16, 2236, 178 ]),
        low : rect('lidin', [ 24, 1582, 2228, 1692 ]),
        left : rect('lidin', [ 10, 190, 155, 1560 ]),
        right : rect('lidin', [ 2098, 190, 2235, 1560 ]),
        over : S.lidin({}),
        under : S.lidout({fx : 1}),
        planks : [ plank(2, 0), plank(8, 0, 1.03), plank(5, 1, .95), plank(1, 3), plank(11, 0, 1.04), plank(3, 0, .93) ]
    },
    front : {
        top : rect('front', [ 16, 12, 2212, 130 ]),
        low : rect('front', [ 16, 672, 2212, 786 ]),
        left : rect('front', [ 15, 142, 160, 655 ]),
        right : rect('front', [ 2064, 142, 2212, 655 ]),
        over : S.front({}),
        under : S.back({fx : 1}),
        planks : [ plank(3, 2), plank(0, 1, .94), plank(6, 0, 1.03), plank(2, 3) ]
    },
    back : {
        top : rect('back', [ 16, 8, 2212, 128 ]),
        low : rect('back', [ 16, 674, 2212, 788 ]),
        left : rect('back', [ 14, 142, 158, 655 ]),
        right : rect('back', [ 2068, 142, 2212, 655 ]),
        over : S.back({}),
        under : S.front({fx : 1}),
        planks : [ plank(1, 1), plank(10, 0, 1.04), plank(2, 1, .95), plank(0, 2) ]
    },
    right : {
        top : rect('right', [ 22, 18, 1310, 126 ]),
        low : rect('right', [ 22, 672, 1310, 780 ]),
        left : rect('right', [ 20, 142, 146, 655 ]),
        right : rect('right', [ 1184, 142, 1306, 655 ]),
        over : S.right({}),
        under : S.left({}),
        planks : [ plank(5, 0), plank(9, 1, 1.03), plank(7, 2, .94), plank(8, 1) ]
    },
    left : {
        top : rect('left', [ 22, 18, 1310, 124 ]),
        low : rect('left', [ 22, 676, 1310, 780 ]),
        left : rect('left', [ 20, 142, 146, 655 ]),
        right : rect('left', [ 1184, 142, 1302, 655 ]),
        over : S.left({fx : 1}),
        under : S.right({fx : 1}),
        planks : [ plank(11, 2), plank(6, 1, .95), plank(10, 3, 1.03), plank(4, 1) ]
    },
    floor : {planks : [ plank(1, 2, .97), plank(3, 3), plank(0, 3, .92), plank(2, 2, 1.02), plank(9, 0, .96) ]}
};
const pick = (n, s, t) => {
    const p = PANELS[n], b = B[n];
    if (n === 'rim' || n === 'dark')
        return rect('lidin', [ 180, 1590, 2060, 1695 ])(s / p.w, t / p.h);
    if (n === 'edge1' || n === 'edge2') {
        const v = n === 'edge1' ? [ 'edge', 40, 2215, 12, 54, 64, 196 ] : [ 'edgeR', 40, 1640, 34, 55, 74, 192 ],
              q = t < LIP ? [ v[3], v[4], t / LIP ] : [ v[5], v[6], (t - LIP) / (p.h - LIP) ];
        return sample(V[v[0]], lerp(v[1], v[2], s / p.w), lerp(q[0], q[1], q[2]));
    }
    if (t < p.rail)
        return b.top(s / p.w, t / p.rail);
    if (t > p.h - p.rail)
        return b.low(s / p.w, (t - p.h + p.rail) / p.rail);
    const v = (t - p.rail) / (p.h - 2 * p.rail);
    if (s < p.post)
        return b.left(s / p.post, v);
    if (s > p.w - p.post)
        return b.right((s - p.w + p.post) / p.post, v);
    const u = (s - p.post) / (p.w - 2 * p.post);
    if (p.post)
        for (const up of [true, false]) {
            const q = brace(p, s, up), e = (t - q.mid) / q.half;
            if (Math.abs(e) < 1)
                return (up ? b.over : b.under)(u, (e + 1) / 2);
        }
    const i = Math.max(0, Math.min(p.n - 1, Math.floor((t - p.first) / p.pitch)));
    return b.planks[i](u, Math.max(0, Math.min(1, (t - p.first) / p.pitch - i)));
};

const im = Buffer.alloc(W * W * 3), used = new Uint8Array(W * W), SS = 3;
for (const [n, p] of Object.entries(PANELS)) {
    const x1 = p.x + p.w * D, y1 = p.y + p.h * D;
    if (x1 + PAD > W || y1 + PAD > W)
        throw Error('panel poza tekstura: ' + n);
    for (let y = p.y - PAD; y < y1 + PAD; y++)
        for (let x = p.x - PAD; x < x1 + PAD; x++) {
            const c = [ 0, 0, 0 ], k = y * W + x;
            if (used[k])
                throw Error('panele zachodza: ' + n);
            used[k] = 1;
            for (let q = 0; q < SS * SS; q++) {
                const s = (x + (q % SS + .5) / SS - p.x) / D, t = (y + ((q / SS | 0) + .5) / SS - p.y) / D;
                pick(n, Math.max(0, Math.min(p.w, s)), Math.max(0, Math.min(p.h, t))).forEach((v, g) => c[g] += v);
            }
            c.forEach((v, g) => im[k * 3 + g] = Math.min(255, Math.round(v / SS / SS)));
        }
}
save(out, W, W, im);
console.log(
    'atlas', W, 'pikseli na jednostke', D, 'zajete', (used.reduce((a, b) => a + b) / W / W * 100).toFixed(1) + '%');
