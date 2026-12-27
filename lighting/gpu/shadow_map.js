// node shadow_map.js LEVEL LAMPS.json OUT.png: where the background blocks the light of every lamp, one colour per lamp
const fs = require('fs'), os = require('os'), T = require('./light_tools.js');
T.safeCores();
const [, , n, lampFile, out] = process.argv, tmp = `${os.tmpdir()}/shadow_${process.pid}`,
                        COL =
                            [
                                [ 70, 150, 255 ], [ 255, 140, 40 ], [ 90, 230, 110 ], [ 235, 90, 220 ],
                                [ 255, 225, 70 ], [ 90, 230, 230 ]
                            ],
                        hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
(async () => {
    const make = async (id, shade) => {
        const f = `${tmp}_${id}.shape`;
        await T.level2(n, {LAMPS : lampFile, OUT : `${tmp}_${id}.g17l`, SHAPE : f, SHADE : shade});
        return T.shape(f);
    };
    const [lit, full] = await Promise.all([ make('a', '1'), make('b', '0') ]),
                bg = T.readPng(`${__dirname}/../levels/${n}/o.png`), Z = 2, w = bg.w * Z, h = bg.h * Z,
                rgb = Buffer.alloc(w * h * 3), {W, H, S} = lit, texts = [], dots = [];
    const lost = lit.lamps.map((l, i) => {
        const top = full.light[i].reduce((a, b) => Math.max(a, b), 0);
        return full.light[i].map((v, k) => v > .04 * top && !lit.light[i][k] ? Math.min(1, .45 + v / top) : 0);
    });
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const X = x / Z / S, Y = y / Z / S, x0 = Math.min(W - 1, X | 0), y0 = Math.min(H - 1, Y | 0),
                  x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), a = X - x0, b = Y - y0,
                  s = ((y / Z | 0) * bg.w + (x / Z | 0)) * 3, d = (y * w + x) * 3;
            const c = [ 0, 1, 2 ].map(j => bg.rgb[s + j] * .75 + 14);
            lost.forEach((m, i) => {
                const k = .62 * ((m[y0 * W + x0] * (1 - a) + m[y0 * W + x1] * a) * (1 - b) +
                                    (m[y1 * W + x0] * (1 - a) + m[y1 * W + x1] * a) * b);
                for (let j = 0; j < 3; j++)
                    c[j] += (COL[i % COL.length][j] - c[j]) * k;
            });
            for (let j = 0; j < 3; j++)
                rgb[d + j] = c[j];
        }
    const L = 34, hh = h + L * (lit.lamps.length + 2), all = Buffer.alloc(w * hh * 3, 20);
    rgb.copy(all);
    T.savePng(tmp + '.png', w, hh, all);
    lit.lamps.forEach((l, i) => {
        const y = h + L * (i + .8),
              part = 100 * lost[i].filter(v => v).length / Math.max(1, full.light[i].filter(v => v).length);
        dots.push({x : 26, y, r : 11, fill : hex(COL[i % COL.length])});
        texts.push({x : 48, y : y - 13, size : 20, c : '#ffffff', s : `${i + 1}  ${l.n}`});
        console.log(i + 1, l.n, 'zasloniete', part.toFixed(0) + '% zasiegu');
    });
    texts.push({
        x : 14,
        y : h + L * (lit.lamps.length + .7),
        size : 17,
        c : '#b8b8b8',
        s : 'Kolor = miejsce, do którego ta lampa nie dochodzi, bo coś ją zasłania.'
    });
    await T.draw(tmp + '.png', {lines : [], dots, texts}, out);
    for (const f of ['_a.shape', '_b.shape', '_a.g17l', '_b.g17l', '.png'])
        fs.rmSync(tmp + f, {force : true});
})();
