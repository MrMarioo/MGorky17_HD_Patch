// node room.js [filter]: walking rooms without a battle grid. Fits depth = za + zb * viewDepth so that the walkable cells of the .wm file lie at zLevel in the depth map
const fs = require('fs'), Zb = require('./zbf.js'), KL = require('./camera_lev.js');
// The large scrolling maps have a parallel camera, one unit is one background pixel and the depth map holds heights: d = g0 - height * per
const map = (n, f) => {
    const q = Zb.load(f('zbf')), b = fs.readFileSync(f('wm')), cw = b.readUInt32LE(0), ch = b.readUInt32LE(4),
          c = fs.readFileSync(f('cfg'), 'latin1'), num = k => +c.match(new RegExp(k + '\\s+([-\\d.]+)'))[1],
          g0 = num('g0'), ratio = [], count = {},
          cell = (x, y) => x < cw && y < ch && b[8 + (y * cw + x) * 3] ? b.readInt16LE(9 + (y * cw + x) * 3) : null;
    for (let y = 0; y < ch; y++)
        for (let x = 0; x < cw; x++) {
            const z = cell(x, y), X = x * 8 + 4, Y = y * 8 + 4;
            if (z === null || X >= q.w || Y >= q.h)
                continue;
            const k = Math.round(z / 10) * 10;
            count[k] = (count[k] || 0) + 1;
            if (Math.abs(z) > 40)
                ratio.push((g0 - q.z[Y * q.w + X]) / z);
        }
    ratio.sort((a, b) => a - b);
    const per = ratio.length > 300 ? ratio[ratio.length >> 1] : (g0 - num('g1')) / num('gscale'),
          floors = Object.entries(count).filter(e => e[1] > 60).sort((a, b) => b[1] - a[1]).map(e => +e[0]);
    return {
        n,
        map : 1,
        unit : 1,
        g : {z : floors[0], sx : 47},
        actors : [],
        field : () => [0, 0, 0],
        q,
        g0,
        per,
        plane : num('frontPlane'),
        floors,
        cell
    };
};
exports.level = n => {
    const f = e => `${__dirname}/rooms/${n}/${n}.${e}`;
    if (fs.existsSync(f('bkg')))
        return map(n, f);
    const lev = fs.readFileSync(f('lev'), 'latin1'), q = Zb.load(f('zbf')),
          cs = +(lev.match(/cameraScale\s*=\s*([\d.]+)/) || [ 0, .0057 ])[1], b = fs.readFileSync(f('wm')),
          cw = b.readUInt32LE(0), ch = b.readUInt32LE(4), z = +lev.match(/zLevel\s*=\s*([-\d.]+)/)[1] / cs,
          cfg = fs.existsSync(f('cfg')) ? f('cfg') : __dirname + '/rooms/none.cfg',
          own = require('./rooms/cameras.json')[n], K = KL(f('lev'), cfg, q.w, q.h, 1, own);
    return {
        n,
        unit : own.unit,
        camera : own,
        g : {z, sx : 47 * own.unit},
        actors : [],
        field : () => [0, 0, 0],
        q,
        z,
        K,
        cw,
        ch,
        cs,
        cell : (x, y) => b.readUIntLE(8 + (y * cw + x) * 3, 3),
        own : fs.existsSync(f('cfg'))
    };
};
exports.fit = L => {
    const {q, K, cw, ch, z} = L, P = [];
    for (let r = 0; r < ch; r++)
        for (let c = 0; c < cw; c++) {
            if (!L.cell(c, r))
                continue;
            const x = c * 8 + 4, y = r * 8 + 4;
            if (x >= q.w || y >= q.h || !q.z[y * q.w + x])
                continue;
            const a = K.unproj(x, y, -1)[2], b = K.unproj(x, y, -2)[2], Z = -1 + (z - a) / (a - b);
            if (Z < 0)
                P.push({Z, d : q.z[y * q.w + x], h : 1 / Math.abs(a - b), x, y});
        }
    const err = (za, zb) => P.map(p => ((p.d - za) / zb - p.Z) / p.h), tol = 3 * (L.unit || 1),
          score = (za, zb) => err(za, zb).reduce((s, e) => s + Math.max(0, 1 - Math.abs(e) / tol), 0);
    let best = [ K.za, K.zb, L.own ? score(K.za, K.zb) : 0 ], seed = 7;
    const cfg = best, rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < 8000 && P.length > 10; i++) {
        const a = P[rnd() * P.length | 0], b = P[rnd() * P.length | 0], zb = (a.d - b.d) / (a.Z - b.Z),
              za = a.d - zb * a.Z;
        if (!(zb > 0) || !isFinite(zb))
            continue;
        const s = score(za, zb);
        if (s > best[2])
            best = [ za, zb, s ];
    }
    let [za, zb] = best;
    for (let i = 0; i < 6; i++) {
        const e = err(za, zb), I = P.filter((p, j) => Math.abs(e[j]) < tol), n = I.length;
        if (n < 10)
            break;
        const mZ = I.reduce((a, p) => a + p.Z, 0) / n, md = I.reduce((a, p) => a + p.d, 0) / n;
        zb = I.reduce((a, p) => a + (p.Z - mZ) * (p.d - md), 0) / I.reduce((a, p) => a + (p.Z - mZ) ** 2, 0);
        za = md - zb * mZ;
    }
    const st = (a, b) => {
        const e = err(a, b).map(Math.abs).sort((x, y) => x - y), n = e.length;
        return `${(100 * e.filter(v => v < tol).length / n).toFixed(0)}% med ${e[n >> 1].toFixed(1)}`;
    };
    return {fit : [ za, zb ], n : P.length, own : L.own ? st(cfg[0], cfg[1]) : '-', st : st(za, zb), ratio : zb / K.zb};
};
if (require.main === module)
    for (const n of fs.readdirSync(__dirname + '/rooms')
             .filter(n => fs.existsSync(`${__dirname}/rooms/${n}/${n}.wm`) &&
                          !fs.existsSync(`${__dirname}/rooms/${n}/${n}.bkg`) && n.includes(process.argv[2] || ''))) {
        const L = exports.level(n), F = exports.fit(L);
        fs.writeFileSync(`${__dirname}/rooms/${n}/fit.json`, JSON.stringify({fit : F.fit}));
        console.log(n.padEnd(24), 'floor', L.z.toFixed(0).padEnd(7), 'cells', String(F.n).padEnd(5), 'cfg',
            F.own.padEnd(14), 'fit', F.st.padEnd(14), 'zb/cfg', F.ratio.toFixed(2));
    }
