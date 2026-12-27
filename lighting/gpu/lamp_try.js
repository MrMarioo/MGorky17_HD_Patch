// node lamp_try.js LEVEL DIR: builds DIR\lamps.json for a level into DIR only and checks it against DIR\painted.json (painted_light.js runs by itself when missing).
// DIR\view.png: original and lit background side by side; DIR\map.png: true shape of the light of every lamp; DIR\report.json and the printed text: findings.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), T = require('./light_tools.js');
T.safeCores();
const [, , n, dirArg] = process.argv, dir = path.resolve(dirArg), F = f => path.join(dir, f);
const KEYS = 'n over at post head to up c m r s inn out shadow glow wall flicker why'.split(' ');
const check = J => {
    const e = [], L = J.lamps, pt = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
    if (!Array.isArray(L) || !L.length || L.length > 7)
        return [ 'lamps must be a list of 1 to 7 lamps' ];
    L.forEach((l, i) => {
        const w = `lamp ${i + 1} (${l.n}): `;
        for (const k of Object.keys(l))
            if (!KEYS.includes(k))
                e.push(w + 'unknown field ' + k);
        if (!l.n)
            e.push(w + 'needs a name n');
        if (!pt(l.over) && !pt(l.at) && !(pt(l.post) && pt(l.head) && pt(l.to)))
            e.push(w + 'needs over or at (or post, head and to)');
        if (!l.post && !(l.up >= 10 && l.up <= 600))
            e.push(w + 'up must be 10 to 600');
        if (!(l.m > 0 && l.m <= 14))
            e.push(w + 'm must be above 0 and at most 14');
        if ((l.inn || l.out) && !(l.inn > 0 && l.out > l.inn && l.out <= 80))
            e.push(w + 'needs 0 < inn < out <= 80');
        if (l.flicker && ![ 'faulty', 'dying' ].includes(l.flicker))
            e.push(w + 'flicker must be "faulty" or "dying"');
        if (l.wall && !(l.wall.length === 2 && l.wall.every(pt)))
            e.push(w + 'wall needs two points');
        if (typeof l.c === 'string' ? !['sodium', 'warm', 'bulb', 'white', 'cold', 'teal', 'red'].includes(l.c)
                                    : !(Array.isArray(l.c) && l.c.length === 3 && l.c.every(v => v >= 0 && v <= 1)))
            e.push(w + 'c must be a known colour name or three numbers from 0 to 1');
    });
    return e;
};
// Lines of equal strength on the grid, joined into polylines.
const contour = (a, W, H, t) => {
    const at = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : a[y * W + x], seg = new Map(), add = (p, q) => {
        const k = p.map(v => v.toFixed(3)).join();
        if (!seg.has(k))
            seg.set(k, []);
        seg.get(k).push({p, q});
    };
    for (let y = -1; y < H; y++)
        for (let x = -1; x < W; x++) {
            const v = [ at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1) ],
                  b = v.reduce((s, z, i) => s | (z > t) << i, 0);
            if (!b || b === 15)
                continue;
            const c = [ [ x, y ], [ x + 1, y ], [ x + 1, y + 1 ], [ x, y + 1 ] ], cut = i => {
                const j = (i + 1) % 4, k = (t - v[i]) / (v[j] - v[i]);
                return [ 0, 1 ].map(d => +(c[i][d] + (c[j][d] - c[i][d]) * k).toFixed(3));
            };
            const inn = [], out = [];
            for (let i = 0; i < 4; i++) {
                const A = v[i] > t, B = v[(i + 1) % 4] > t;
                if (A !== B)
                    (A ? out : inn).push(cut(i));
            }
            out.forEach((p, i) => add(p, inn[i]));
        }
    const res = [];
    for (const L of seg.values())
        while (L.length) {
            let s = L.pop();
            const line = [ s.p, s.q ];
            for (;;) {
                const nx = seg.get(s.q.map(v => v.toFixed(3)).join());
                if (!nx || !nx.length)
                    break;
                s = nx.pop();
                line.push(s.q);
            }
            res.push(line);
        }
    return res;
};
(async () => {
    const J = JSON.parse(fs.readFileSync(F('lamps.json'), 'utf8')), bad = check(J);
    if (bad.length) {
        console.log('lamps.json is wrong:\n' + bad.join('\n'));
        process.exit(2);
    }
    if (!fs.existsSync(F('painted.json')))
        await T.run('node', [ 'painted_light.js', n, dir ], {}, 3);
    const D = JSON.parse(fs.readFileSync(F('painted.json'), 'utf8')), done = await T.slot();
    try {
        const env = i => ({LAMPS : F('lamps.json'), OUT : F(`_${i}.g17l`), SHAPE : F(`_${i}.shape`)}),
              md = f => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
        // Two equal builds: one computer core makes mistakes now and then.
        let same = false;
        for (let t = 0; t < 3 && !same; t++) {
            await Promise.all([ 1, 2 ].map(i => T.level2(n, env(i))));
            same = [ 'g17l', 'shape' ].every(e => md(F('_1.' + e)) === md(F('_2.' + e)));
        }
        if (!same)
            throw new Error('three pairs of builds differ');
        fs.renameSync(F('_1.g17l'), F('level.g17l'));
        fs.unlinkSync(F('_2.g17l'));
        const L = T.shape(F('_1.shape')), {w, h, W, H, S} = L, N = W * H;
        fs.unlinkSync(F('_1.shape'));
        fs.unlinkSync(F('_2.shape'));
        await T.run('node', [ 'full_view.js', n, F('_lit.png') ], {G17L : F('level.g17l'), KMAP : F('_k.bin'), RT_KARTA : '1', TILES : '4'}, 4);
        const o = T.readPng(`${__dirname}/../levels/${n}/o.png`), lit = T.readPng(F('_lit.png')),
              K = new Float32Array(new Uint8Array(fs.readFileSync(F('_k.bin'))).buffer);
        fs.unlinkSync(F('_lit.png'));
        fs.unlinkSync(F('_k.bin'));

        const f = w > 960 ? .7 : 1, vw = w * f | 0, vh = h * f | 0, V = Buffer.alloc((vw * 2 + 10) * vh * 3);
        [o, lit].forEach((p, s) => {
            for (let y = 0; y < vh; y++)
                for (let x = 0; x < vw; x++)
                    for (let c = 0; c < 3; c++) {
                        const X = Math.min(w - 2, x / f), Y = Math.min(h - 2, y / f), i = (Y | 0) * w + (X | 0),
                              a = X % 1, b = Y % 1, q = j => p.rgb[j * 3 + c];
                        V[(y * (vw * 2 + 10) + x + s * (vw + 10)) * 3 + c] =
                            (q(i) * (1 - a) + q(i + 1) * a) * (1 - b) + (q(i + w) * (1 - a) + q(i + w + 1) * a) * b;
                    }
        });
        T.savePng(F('view.png'), vw * 2 + 10, vh, V);

        // Painted light against the light of the lamps.
        const E = new Float32Array(N), mul = new Float32Array(N);
        for (let i = 0; i < N; i++) {
            const x = Math.min(w - 1, i % W * S), y = Math.min(h - 1, (i / W | 0) * S), j = y * w + x;
            mul[i] = K[j];
            E[i] = .3 * o.rgb[j * 3] + .59 * o.rgb[j * 3 + 1] + .11 * o.rgb[j * 3 + 2];
        }
        const soft = T.blur(E, W, H, 3), light = L.light.map(a => T.blur(a, W, H, 1)), msg = [], warn = [],
              R = {level : n, spots : [], lamps : []};
        for (const s of D.spots) {
            const k = s.cells.reduce((a, i) => a + mul[i], 0) / s.cells.length,
                  by = light.map(a => s.cells.reduce((q, i) => q + a[i], 0) / s.cells.length),
                  all = by.reduce((a, b) => a + b, 0),
                  main = all > .02 ? by.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0])[0][1] + 1 : 0,
                  rel = k / (.55 * (L.otocz || 1));
            R.spots.push({no : s.no, multiplier : +k.toFixed(2), lamp : main});
            msg.push(`painted ${s.no} (${s.kind} ${s.at}, brightness ${s.bright}): light x${k.toFixed(2)}${
                main ? `, mostly lamp ${main}` : ', no lamp'}`);
            if (rel < 1.3 && s.bright > 1.4 * D.typical)
                warn.push(`NO LAMP at painted light ${s.no} (${s.at}), x${k.toFixed(2)}`);
        }
        const core = light.map(a => {
            const m = a.reduce((x, y) => Math.max(x, y), 0);
            return {
                m,
                set : a.map(v => m > 0 && v > .3 * m ? 1 : 0),
                n : a.reduce((s, v) => s + (m > 0 && v > .3 * m), 0)
            };
        });
        L.lamps.forEach((l, i) => {
            const c = core[i], black = c.n ? c.set.reduce((s, v, j) => s + (v && soft[j] < 12), 0) / c.n : 1, q = {
                no : i + 1,
                n : l.n,
                area : +(100 * c.n / N).toFixed(1),
                black : +(100 * black).toFixed(0),
                hidden : l.hidden
            };
            R.lamps.push(q);
            msg.push(`lamp ${i + 1} ${l.n}: lights ${q.area}% of the picture, ${
                q.black}% of that is black background, strongest ${c.m.toFixed(2)}${
                l.hidden ? ', hidden behind the background' : ''}`);
            if (black > .4)
                warn.push(`WASTED lamp ${i + 1} ${l.n}: ${q.black}% of its light falls on black background`);
            if (c.n < 12)
                warn.push(`LAMP ${i + 1} ${
                    l.n} lights almost nothing: it may be inside an object, behind a wall or aimed out of the picture`);
            for (let j = 0; j < i; j++) {
                const both =
                    c.set.reduce((s, v, k) => s + (v && core[j].set[k]), 0) / Math.max(1, Math.min(c.n, core[j].n));
                if (both > .45)
                    warn.push(`OVERLAP lamps ${j + 1} and ${i + 1}: ${(100 * both).toFixed(0)}% of the smaller one`);
            }
        });
        R.warnings = warn;
        fs.writeFileSync(F('report.json'), JSON.stringify(R, null, 1));
        console.log(msg.join('\n') + '\n' + (warn.length ? warn.join('\n') : 'no warnings'));

        // The map: the original darkened outside the light, tinted by the lamps, with lines of equal light (30% and 8% of the lamp's strongest place).
        const z = w > 960 ? 1.5 : 2, ml = 60, mr = 60, pts = L.lamps.map(l => l.p),
              mt = Math.max(60, Math.min(420, 45 - Math.min(...pts.map(p => p[1])))),
              over = Math.max(0, Math.min(200, Math.max(...pts.map(p => p[1])) - h + 25)),
              side =
                  [
                      Math.max(ml, Math.min(260, 30 - Math.min(...pts.map(p => p[0])))),
                      Math.max(mr, Math.min(260, Math.max(...pts.map(p => p[0])) - w + 30))
                  ],
              mb = 62 + over + 23 * L.lamps.length, MW = Math.round((w + side[0] + side[1]) * z),
              MH = Math.round((h + mt + mb) * z), B = Buffer.alloc(MW * MH * 3), X = x => (x + side[0]) * z,
              Y = y => (y + mt) * z;
        const show = light.map((a, i) => T.blur(a.map(v => core[i].m > 0 ? Math.min(1, v / core[i].m) : 0), W, H, 1));
        for (let i = 0; i < MW * MH; i++)
            B.set([ 21, 22, 26 ], i * 3);
        for (let y = 0; y < h * z; y++)
            for (let x = 0; x < w * z; x++) {
                const sx = Math.min(w - 1, x / z | 0), sy = Math.min(h - 1, y / z | 0),
                      gx = Math.min(W - 1.001, sx / S), gy = Math.min(H - 1.001, sy / S), i = (gy | 0) * W + (gx | 0),
                      a = gx % 1, b = gy % 1, i1 = gx + 1 < W ? 1 : 0, w1 = gy + 1 < H ? W : 0;
                const t = show.map(q => Math.sqrt((q[i] * (1 - a) + q[i + i1] * a) * (1 - b) +
                                                  (q[i + w1] * (1 - a) + q[i + w1 + i1] * a) * b)),
                      all = Math.min(1, t.reduce((p, q) => p + q, 0)),
                      j = (Math.round(y + mt * z) * MW + Math.round(x + side[0] * z)) * 3;
                for (let c = 0; c < 3; c++)
                    B[j + c] =
                        Math.min(255, 255 * Math.pow(o.rgb[(sy * w + sx) * 3 + c] / 255, .75) * (.38 + .55 * all) +
                                          t.reduce((p, q, k) => p + q * 52 * L.lamps[k].c[c], 0));
            }
        T.savePng(F('_map.png'), MW, MH, B);
        const lines = [], dots = [], texts = [ {x : 16, y : 12, s : `${n}: światła`, size : 15 * z, c : '#ffffff'} ],
              hex = c => '#' + c.map(v => ('0' + Math.round(255 * v / Math.max(...c)).toString(16)).slice(-2)).join('');
        L.lamps.forEach((l, i) => {
            const c = hex(l.c);
            let ray = [];
            for (const [t, dash] of [[ .08, 1 ], [ .3, 0 ]])
                for (const p of contour(show[i], W, H, t)) {
                    if (p.length < (dash ? 26 : 18))
                        continue;
                    const s = p.map((q, k) => {
                        const r = [ -2, -1, 0, 1, 2 ].map(d => p[Math.max(0, Math.min(p.length - 1, k + d))]);
                        return [ 0, 1 ].map(d => r.reduce((a, b) => a + b[d], 0) / 5 * S);
                    });
                    lines.push({
                        p : s.flatMap(q => [+X(q[0]).toFixed(1), +Y(q[1]).toFixed(1)]),
                        c,
                        w : (dash ? .8 : 1.5) * z,
                        dash
                    });
                    if (!dash)
                        ray.push(...s);
                }
            const P = [ X(l.p[0]), Y(l.p[1]) ].map(v => +v.toFixed(1));
            for (let k = 0; k < Math.min(18, ray.length); k++) {
                const q = ray[Math.floor(k * ray.length / 18)];
                lines.push({p : [...P, +X(q[0]).toFixed(1), +Y(q[1]).toFixed(1) ], c, w : .45 * z, arrow : 1});
            }
            if (l.aim)
                lines.push({p : [...P, +X(l.aim[0]).toFixed(1), +Y(l.aim[1]).toFixed(1) ], c, w : 1.6 * z, arrow : 1});
            if (l.wall)
                lines.push({p : l.wall.flatMap(q => [X(q[0]), Y(q[1])]), c : '#ffffff', w : 2 * z});
            const y = (h + mt + over + 12 + 23 * i) * z;
            for (const [px, py] of [P, [ X(12), y + 8 * z ]]) {
                dots.push({
                    x : px,
                    y : py,
                    r : 9 * z,
                    fill : l.hidden ? '#202226' : c,
                    line : l.hidden ? c : '#000000',
                    dash : l.hidden
                });
                texts.push({x : px, y : py, s : String(i + 1), size : 11 * z, c : l.hidden ? c : '#000000', mid : 1});
            }
            texts.push({
                x : X(28),
                y,
                s : `${l.n}: moc ${l.m}, wysokość ${l.up}${
                    l.inn ? `, stożek ${l.inn}–${l.out}°` : ', na wszystkie strony'}${
                    l.hidden ? ', lampa schowana za przedmiotem' : ''}${l.wall ? ', ucięte ścianą' : ''}`,
                size : 11 * z,
                c : '#ffffff'
            });
        });
        texts.push({
            x : X(0),
            y : (h + mt + over + 18 + 23 * L.lamps.length) * z,
            s : `Linia pełna = jasny środek, przerywana = dokąd światło widać. Kształt razem z cieniami tła. Jasność poza światłem: ${
                L.otocz}`,
            size : 10 * z,
            c : '#b8bcc4'
        });
        await T.draw(F('_map.png'), {lines, dots, texts}, F('map.png'));
        fs.unlinkSync(F('_map.png'));
    } finally {
        done();
    }
})().catch(e => {
    console.error(String(e.stack || e).slice(0, 900));
    process.exit(1);
});
