// node fit_floor.js [filter]: fits depth = za + zb * viewDepth so that the walkable fields of the battle grid lie at centerZ in the depth map
const fs = require('fs'), O = require('./overview.js');
exports.fit = L => {
    const {q, g, K} = L, P = [];
    for (let r = 0; r < g.h; r++)
        for (let c = 0; c < g.w; c++) {
            if (!g.map[r] || g.map[r][c] !== '.')
                continue;
            for (const [a, b] of [[ 0, 0 ], [ .3, .3 ], [ -.3, .3 ], [ .3, -.3 ], [ -.3, -.3 ]]) {
                const w = L.field(c + a, r + b), p = K.proj(w), x = Math.round(p[0]), y = Math.round(p[1]);
                if (x < 2 || y < 2 || x >= q.w - 2 || y >= q.h - 2 || !q.z[y * q.w + x])
                    continue;
                const u = K.proj([ w[0], w[1], w[2] + g.sx ]);
                // view depth change of one field of height, seen along the same pixel
                const e = K.unproj(p[0], p[1], p[2]), f = K.unproj(p[0], p[1], p[2] * 1.001),
                      dz = (f[2] - e[2]) / (p[2] * .001);
                P.push({Z : p[2], d : q.z[y * q.w + x], h : 1 / dz * g.sx, x, y, c, r});
            }
        }
    const err = (za, zb) => P.map(p => ((p.d - za) / zb - p.Z) / p.h); // floor height error in fields
    const score = (za, zb) => err(za, zb).reduce((a, e) => a + (Math.abs(e) < .12 ? 1 - Math.abs(e) / .12 : 0), 0);
    let best = [ K.za, K.zb, score(K.za, K.zb) ], cfg = best;
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < 6000 && P.length > 10; i++) {
        const a = P[rnd() * P.length | 0], b = P[rnd() * P.length | 0];
        if (Math.abs(a.Z - b.Z) < 1e-3)
            continue;
        const zb = (a.d - b.d) / (a.Z - b.Z), za = a.d - zb * a.Z;
        if (!(zb > 0))
            continue;
        const s = score(za, zb);
        if (s > best[2])
            best = [ za, zb, s ];
    }
    // least squares on the inliers
    const one = L.K.zb;
    let [za, zb] = best;
    for (let i = 0; i < 5; i++) {
        const e = err(za, zb), I = P.filter((p, j) => Math.abs(e[j]) < .12), n = I.length;
        if (n < 10)
            break;
        const mZ = I.reduce((a, p) => a + p.Z, 0) / n, md = I.reduce((a, p) => a + p.d, 0) / n,
              s1 = I.reduce((a, p) => a + (p.Z - mZ) * (p.d - md), 0), s2 = I.reduce((a, p) => a + (p.Z - mZ) ** 2, 0);
        zb = s1 / s2;
        za = md - zb * mZ;
    }
    // Some depth maps were rendered with another camera: a slightly curved relation, view depth = a + b d + c d d.
    const ez = (q, p) => (q[0] + q[1] * p.d + q[2] * p.d * p.d - p.Z) / p.h,
          sq = q => P.reduce((a, p) => a + Math.max(0, 1 - Math.abs(ez(q, p)) / .12), 0);
    let quad = [ -za / zb, 1 / zb, 0 ], qs = sq(quad);
    const lin = qs;
    for (let i = 0; i < 20000 && P.length > 10; i++) {
        const [a, b, c] = [ 0, 0, 0 ].map(() => P[rnd() * P.length | 0]), d1 = (b.Z - a.Z) / (b.d - a.d),
                     d2 = (c.Z - b.Z) / (c.d - b.d), e = (d2 - d1) / (c.d - a.d);
        if (!isFinite(e) || !(d1 > 0) || !(d2 > 0))
            continue;
        const q = [ a.Z - d1 * a.d + e * a.d * b.d, d1 - e * (a.d + b.d), e ], s = sq(q);
        if (s > qs) {
            qs = s;
            quad = q;
        }
    }
    const curved = qs > lin * 1.15;
    // same slope as in the .cfg file, only the offset fitted
    const es = P.map(p => p.d - K.zb * p.Z).sort((a, b) => a - b);
    let bo = null;
    for (const o of es) {
        const s = score(o, K.zb);
        if (!bo || s > bo[1])
            bo = [ o, s ];
    }
    const st = (a, b) => {
        const e = err(a, b).map(Math.abs).sort((x, y) => x - y), n = e.length;
        return n ? `${(100 * e.filter(v => v < .1).length / n).toFixed(0)}% med ${e[n >> 1].toFixed(2)}` : '-';
    };
    return {
        n : P.length,
        cfg : [ K.za, K.zb ],
        fit : [ za, zb ],
        off : bo && [ bo[0], K.zb ],
        st,
        P,
        err,
        curved,
        quad,
        zc : curved ? d => quad[0] + quad[1] * d + quad[2] * d * d : d => (d - za) / zb,
        gain : qs / lin,
        ez : p => ez(curved ? quad : [ -za / zb, 1 / zb, 0 ], p)
    };
};
if (require.main === module)
    for (const n of fs.readdirSync(__dirname + '/levels')
             .filter(n => fs.existsSync(`${__dirname}/levels/${n}/${n}.zbf`) &&
                          (!process.argv[2] || n.includes(process.argv[2])))) {
        const L = O.level(n), F = exports.fit(L);
        fs.writeFileSync(
            `${__dirname}/levels/${n}/fit.json`, JSON.stringify({fit : F.fit, ...(F.curved ? {quad : F.quad} : {})}));
        console.log(n.padEnd(28), 'pts', String(F.n).padEnd(5), 'cfg', F.st(...F.cfg).padEnd(16), 'off',
            F.off ? F.st(...F.off).padEnd(16) : '-', 'fit', F.st(...F.fit).padEnd(16), 'zb',
            (F.fit[1] / F.cfg[1]).toFixed(3), 'curved', F.gain.toFixed(2),
            (100 * F.P.filter(p => Math.abs(F.ez(p)) < .1).length / F.n).toFixed(0) + '%');
    }
