// node limb_test.js model.msh out.obj '{"arms":[[bones],..],"legs":[[..],..]}' [armDeg=60] [legDeg=35] - prints stretched edges and weight jumps
const {readChunks, parseObject} = require('./msh_smooth.js'), fs = require('fs');
const [inp, out, js, ka = '60', kn = '35'] = process.argv.slice(2), L = JSON.parse(js);
const c = readChunks(fs.readFileSync(inp)), ob = [];
c.forEach((x, i) => {
    if (x.type === 4)
        ob.push(parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw));
});
const use = ob.filter(o => o.verts.length > 300), big = use.reduce((a, b) => a.verts.length > b.verts.length ? a : b);
let lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ];
for (const v of big.verts)
    v.p.forEach((x, k) => {
        lo[k] = Math.min(lo[k], x);
        hi[k] = Math.max(hi[k], x);
    });
const H = Math.max(hi[1] - lo[1], (hi[2] - lo[2]) * .8), U = H / 30;
const sw = (v, S) => {
    let a = 0, t = 0;
    for (const [b, w] of v.w) {
        t += w;
        if (S.has(b))
            a += w;
    }
    return a / t;
};
const rot = (p, o, k, d) => {
    const t = d * Math.PI / 180, C = Math.cos(t), s = Math.sin(t), q = p.map((x, i) => x - o[i]),
          [ a, b ] = k === 2   ? [ 0, 1 ]
                     : k === 0 ? [ 1, 2 ]
                               : [ 2, 0 ],
          r = q.slice();
    r[a] = q[a] * C - q[b] * s;
    r[b] = q[a] * s + q[b] * C;
    return r.map((x, i) => x + o[i]);
};
const lim = [];
for (const [typ, arr] of [[ 'ramie', L.arms || [] ], [ 'noga', L.legs || [] ]])
    arr.forEach((bs, n) => {
        const S = new Set(bs), mid = [ 0, 0, 0 ], cen = [ 0, 0, 0 ];
        let a = 0, b = 0;
        for (const v of big.verts) {
            const s = sw(v, S);
            if (s > .3 && s < .7) {
                a++;
                v.p.forEach((x, k) => mid[k] += x);
            }
            if (s > .9) {
                b++;
                v.p.forEach((x, k) => cen[k] += x);
            }
        }
        if (!a || !b) {
            console.log(typ, bs.join(), 'brak przejscia', a, b);
            return;
        }
        const P = mid.map(x => x / a), Q = cen.map(x => x / b);
        let ax, dg;
        if (typ === 'ramie') {
            ax = 2;
            const dx = Q[0] - P[0], dy = Q[1] - P[1],
                  side = Math.sign(Math.abs(dx) > .5 * U ? dx : P[0] - (lo[0] + hi[0]) / 2) || 1;
            dg = (dy < -Math.abs(dx) * .35 ? 1 : -1) * side * ka;
        } else {
            ax = 0;
            dg = (n % 2 ? 1 : -1) * kn;
        }
        lim.push({typ, S, P, ax, dg, bs});
    });
const T = (v) => {
    let q = [ 0, 0, 0 ], t = 0;
    const done = {};
    for (const [b, w] of v.w) {
        t += w;
        const l = lim.find(l => l.S.has(b));
        const p = l ? rot(v.p, l.P, l.ax, l.dg) : v.p;
        for (let k = 0; k < 3; k++)
            q[k] += p[k] * w;
    }
    return q.map(x => x / t);
};
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
let V = '', R = '', UV = '', F = '', n = 0;
const mv = new Map();
for (const o of use) {
    for (const v of o.verts) {
        const q = T(v);
        mv.set(v, q);
        V += 'v ' + q.join(' ') + '\n';
        R += 'v ' + v.p.join(' ') + '\n';
        UV += `vt ${v.uv[0]} ${1 - v.uv[1]}\n`;
    }
    for (const f of o.faces)
        F += 'f ' + f.map(i => `${i + n + 1}/${i + n + 1}`).join(' ') + '\n';
    n += o.verts.length;
}
fs.writeFileSync(out, V + UV + F);
fs.writeFileSync(out + '.rest.obj', R + UV + F);
for (const l of lim) {
    let st = 0, mx = 0, at = null, jump = 0;
    for (const f of big.faces)
        for (let k = 0; k < 3; k++) {
            const a = big.verts[f[k]], b = big.verts[f[(k + 1) % 3]], sa = sw(a, l.S), sb = sw(b, l.S);
            if (sa < .02 && sb < .02 || sa > .98 && sb > .98)
                continue;
            const e = (d(mv.get(a), mv.get(b)) - d(a.p, b.p)) / U;
            if (e > 1)
                st++;
            if (e > mx) {
                mx = e;
                at = a.p.map(x => x.toFixed(1)).join(' ');
            }
            if (Math.abs(sa - sb) > .6)
                jump++;
        }
    console.log(`  ${l.typ} ${l.bs.join()} kat ${l.dg}: rozciagniete ${st}, max ${mx.toFixed(1)} przy [${
        at}], skoki wag ${jump}`);
}
