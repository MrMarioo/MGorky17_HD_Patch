// node weights.js in.msh out.msh hands.json texture.png : hand bones along the arm (24-25-26 right, 19-20-21 left), head rigid on bone 15, collar
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {readPng} = require('../../tools/pngread.js');
const [inp, out, hf, tf] = process.argv.slice(2), ch = readChunks(fs.readFileSync(inp)),
                     H = JSON.parse(fs.readFileSync(hf));
const i = ch.findIndex(c => c.type === 4), o = parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw);
const tex = readPng(tf);
// skin and hair are warm and not red, the collar around the neck is white, navy or red
const skin = v => {
    const [x, y] =
        [ v.uv[0] * tex.w, v.uv[1] * tex.h ].map((t, k) => Math.min((k ? tex.h : tex.w) - 1, Math.max(0, t | 0)));
    const [R, G, B] = tex.px.subarray((y * tex.w + x) * 3, (y * tex.w + x) * 3 + 3);
    return R - B > 24 && G > R * .5;
};
const SMOOTH = 15;
const sm = (x, a, c) => {
    const t = Math.min(1, Math.max(0, (x - a) / (c - a)));
    return t * t * (3 - 2 * t);
};
const mix = (a, c, t, max = 4) => {
    const m = new Map();
    for (const [b, x] of a)
        m.set(b, (m.get(b) || 0) + x * (1 - t));
    for (const [b, x] of c)
        m.set(b, (m.get(b) || 0) + x * t);
    const q = [...m ].filter(e => e[1] > .5).sort((x, y) => y[1] - x[1]).slice(0, max),
          s = q.reduce((x, e) => x + e[1], 0);
    return q.map(([ b, x ]) => [b, x * 100 / s]);
};
const ARM = new Set([ 17, 18, 19, 22, 23, 24 ]);
let nh = 0, ng = 0, nk = 0;
for (const v of o.verts) {
    const h = H[v.uv.map(Math.fround).join()];
    if (h) {
        const [arm, hand, fin] = v.p[0] < 0 ? [ 24, 25, 26 ] : [ 19, 20, 21 ], [ x, thumb ] = h;
        const f = thumb ? 0 : sm(x, 12.8, 13.45), g = sm(x, 11.2, 12.3), c = .15 * sm(x, 10.4, 11.3);
        const w =
            [ [ arm, 100 * (1 - Math.max(g, c)) ], [ hand, 100 * Math.max(g, c) * (1 - f) ], [ fin, 100 * g * f ] ];
        v.w = mix(v.w, w.filter(e => e[1] > 0), sm(x, 10, 10.8));
        nh++;
    }
    // jaw line: everything above the plane from the chin to the nape belongs to the head
    const t = sm(v.p[1] - (23.55 + (v.p[2] + 1) * -.25), -.45, .15) * (Math.hypot(v.p[0], v.p[2] + 1) < 2.6 ? 1 : 0);
    const neck = v.w.reduce((q, [ b, x ]) => q + (b >= 13 && b <= 16 ? x : 0), 0);
    if (t > 0 && neck && (v.p[1] > 24.15 || skin(v))) {
        v.w = mix(v.w, [ [ 15, 100 ] ], t);
        ng++;
    } else if (neck && v.p[1] > 21.8 && v.p[1] < 24.15 && !skin(v)) {
        const h = 20 * sm(v.p[1], 23.2, 24), n = v.w.filter(([ b ]) => b < 13 || b > 16);
        v.w = mix([...n, [ 13, neck * (1 - h / 100) ], [ 15, neck * h / 100 ] ], [], 0);
    }
}
// collar and the cloth under it: arm bones fade out towards the neck, so that a raised arm does not drag the collar along
for (const v of o.verts) {
    const ax = Math.abs(v.p[0]), arm = v.w.reduce((t, [ b, x ]) => t + (ARM.has(b) ? x : 0), 0) / 100;
    if (ax > 4.6 || arm < .01)
        continue;
    const cap = Math.max(sm(ax, 1.5, 4.6), 1 - sm(v.p[1], 20.6, 22));
    if (arm <= cap)
        continue;
    const back = sm(-v.p[2], .6, 2), rest = v.w.filter(([ b ]) => !ARM.has(b));
    const base = [ [ 13, 75 - 25 * back ], [ 29, 25 * (1 - back) ], [ 30, 30 * back ], [ 16, 20 * back ] ];
    const k = cap / arm, own = rest.reduce((t, e) => t + e[1], 0);
    v.w = mix(
        [
            ...v.w.filter(([ b ]) => ARM.has(b)).map(([ b, x ]) => [b, x * k]), ...rest,
            ...base.map(([ b, x ]) => [b, x / 100 * (100 - arm * 100 * k - own)])
        ],
        [], 0);
    nk++;
}
// jacket: the few points of the original leave steps in the weights, visible as kinks in the stripes on the back.
// Five or six bones meet there, cutting the list to four would bring the kinks back; original models have up to six.
const id = new Map(), node = o.verts.map(v => {
    const k = v.p.map(Math.fround).join();
    if (!id.has(k))
        id.set(k, id.size);
    return id.get(k);
});
const P = [], near = Array.from(id, () => new Set());
let cur = [];
o.verts.forEach((v, j) => {
    P[node[j]] = v.p;
    cur[node[j]] = new Map(v.w);
});
for (const f of o.faces)
    for (let k = 0; k < 3; k++) {
        const x = node[f[k]], y = node[f[(k + 1) % 3]];
        if (x !== y) {
            near[x].add(y);
            near[y].add(x);
        }
    }
const mask = P.map(([ x, y ]) => (1 - sm(Math.abs(x), 5, 7)) * sm(y, 14.8, 16) * (1 - sm(y, 21.8, 22.8)));
for (let n = 0; n < SMOOTH; n++)
    cur = cur.map((w, j) => {
        if (mask[j] < .01 || !near[j].size)
            return w;
        const m = new Map();
        let sum = 0;
        for (const q of near[j]) {
            const g = 1 / (.1 + Math.hypot(...P[q].map((x, k) => x - P[j][k])));
            sum += g;
            for (const [b, x] of cur[q])
                m.set(b, (m.get(b) || 0) + x * g);
        }
        const t = .6 * mask[j], z = new Map();
        for (const [b, x] of w)
            z.set(b, x * (1 - t));
        for (const [b, x] of m)
            z.set(b, (z.get(b) || 0) + x / sum * t);
        return z;
    });
o.verts.forEach((v, j) => {
    if (mask[node[j]] >= .01)
        v.w = mix([...cur[node[j]] ], [], 0, 6);
});
const r = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((c, k) => k >= i && k < i + 4 ? r[4 + k - i] : c.raw)));
console.log('dlonie', nh, 'glowa', ng, 'kolnierz', nk);
