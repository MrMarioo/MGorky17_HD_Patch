// node msh_hole.js in.msh tex.png out.msh out_tex.png spec.json
// Cuts a round hole with a raised lip into a surface. spec: {"at":[x,y,z] point near the surface, "dir":[x,y,z] outward axis, "r":hole radius, "depth":d}
// The new faces use a strip drawn into a free rectangle of the texture: columns = angle, rows = outside -> bottom of the hole.
'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, tf, out, to, sf] = process.argv.slice(2), S = JSON.parse(fs.readFileSync(sf, 'utf8'));
const sl = fs.readFileSync(__dirname + '/obj_preview_tex.js', 'utf8'),
      {readPng, png} = new Function(
          'require', sl.slice(sl.indexOf('const fs='), sl.indexOf('const OBJS')) + ';return{readPng,png};')(require);
const T = readPng(tf), c = readChunks(fs.readFileSync(inp)),
      at = c.map((x, k) => x.type === 4 ? k : -1).filter(k => k >= 0),
      OB = at.map(k => parseObject(c[k].raw, c[k + 1].raw, c[k + 2].raw, c[k + 3].raw)),
      bi = OB.reduce((m, o, k) => o.verts.length > OB[m].verts.length ? k : m, 0), o = OB[bi];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nz = a => {
          const l = Math.hypot(...a);
          return a.map(x => x / l);
      }, D = nz(S.dir), A = nz(cr(Math.abs(D[1]) < .9 ? [ 0, 1, 0 ] : [ 1, 0, 0 ], D)), B = cr(D, A);
const L =
          p => {
              const q = p.map((x, k) => x - S.at[k]);
              return [ dot(q, A), dot(q, B), dot(q, D) ];
          },
      G = q => S.at.map((x, k) => x + A[k] * q[0] + B[k] * q[1] + D[k] * q[2]), Q = o.verts.map(v => L(v.p)), R = S.r,
      RO = R * 1.45;
const near =
    o.faces.filter(f => f.every(i => Math.abs(Q[i][2]) < (S.reach || 3) && Math.hypot(Q[i][0], Q[i][1]) < R * 8));
const hit = (x, y) => {
    let b = null;
    for (const f of near) {
        const [p, q, r] = f.map(i => Q[i]), d = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1]);
        if (Math.abs(d) < 1e-9)
            continue;
        const u = ((q[1] - r[1]) * (x - r[0]) + (r[0] - q[0]) * (y - r[1])) / d,
              v = ((r[1] - p[1]) * (x - r[0]) + (p[0] - r[0]) * (y - r[1])) / d, w = 1 - u - v;
        if (u < -1e-6 || v < -1e-6 || w < -1e-6)
            continue;
        const z = u * p[2] + v * q[2] + w * r[2];
        if (!b || z > b.z)
            b = {
                z,
                f,
                uv : [ 0, 1 ].map(k => u * o.verts[f[0]].uv[k] + v * o.verts[f[1]].uv[k] + w * o.verts[f[2]].uv[k])
            };
    }
    return b;
};
const kill = new Set();
for (let a = 0; a < 96; a++)
    for (let k = 0; k <= 12; k++) {
        const h = hit(Math.cos(a / 96 * 6.2832) * RO * k / 12, Math.sin(a / 96 * 6.2832) * RO * k / 12);
        if (!h)
            throw Error('no surface under the hole');
        kill.add(h.f);
    }
const key = i => o.verts[i].p.map(x => x.toFixed(5)).join(), ed = new Map();
for (const f of kill)
    for (let k = 0; k < 3; k++) {
        const a = f[k], b = f[(k + 1) % 3], r = key(b) + '|' + key(a);
        if (ed.has(r))
            ed.delete(r);
        else
            ed.set(key(a) + '|' + key(b), [ a, b ]);
    }
const nx = new Map([...ed.values() ].map(([ a, b ]) => [key(a), [ a, key(b) ]])), st = nx.keys().next().value,
      loop = [];
let k = st;
do {
    const e = nx.get(k);
    if (!e)
        throw Error('open loop');
    loop.push(e[0]);
    k = e[1];
} while (k !== st && loop.length < 999);
if (loop.length !== nx.size)
    throw Error('several loops ' + loop.length + '/' + nx.size);
const ang = i => (Math.atan2(Q[i][1], Q[i][0]) + 6.28318531) % 6.28318531;
let ar = 0;
loop.forEach((i, n) => {
    const j = loop[(n + 1) % loop.length];
    ar += Q[i][0] * Q[j][1] - Q[j][0] * Q[i][1];
});
const ccw = ar > 0, P = ccw ? loop : [...loop ].reverse();
const RM = Math.max(...P.map(i => Math.hypot(Q[i][0], Q[i][1]))) * 1.02;
// free rectangle in the texture
const W = T.w, H = T.h, occ = new Uint8Array(W * H);
for (const ob of OB)
    for (const f of ob.faces) {
        const p = f.map(i => [ob.verts[i].uv[0] * W, ob.verts[i].uv[1] * H]),
              x0 = Math.max(0, Math.floor(Math.min(...p.map(q => q[0]))) - 3),
              x1 = Math.min(W - 1, Math.ceil(Math.max(...p.map(q => q[0]))) + 3),
              y0 = Math.max(0, Math.floor(Math.min(...p.map(q => q[1]))) - 3),
              y1 = Math.min(H - 1, Math.ceil(Math.max(...p.map(q => q[1]))) + 3);
        const d = (p[1][1] - p[2][1]) * (p[0][0] - p[2][0]) + (p[2][0] - p[1][0]) * (p[0][1] - p[2][1]);
        for (let y = y0; y <= y1; y++)
            for (let x = x0; x <= x1; x++) {
                if (Math.abs(d) > 1e-6 && (x1 - x0) * (y1 - y0) > 400) {
                    const u = ((p[1][1] - p[2][1]) * (x - p[2][0]) + (p[2][0] - p[1][0]) * (y - p[2][1])) / d,
                          v = ((p[2][1] - p[0][1]) * (x - p[2][0]) + (p[0][0] - p[2][0]) * (y - p[2][1])) / d, m = -.25;
                    if (u < m || v < m || 1 - u - v < m)
                        continue;
                }
                occ[y * W + x] = 1;
            }
    }
const I = new Int32Array((W + 1) * (H + 1));
for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
        I[(y + 1) * (W + 1) + x + 1] =
            occ[y * W + x] + I[y * (W + 1) + x + 1] + I[(y + 1) * (W + 1) + x] - I[y * (W + 1) + x];
let F = null;
for (const [w, h] of [[ 320, 128 ], [ 256, 96 ], [ 192, 80 ], [ 160, 64 ], [ 128, 48 ], [ 96, 40 ]]) {
    for (let y = 2; y + h < H - 2 && !F; y += 4)
        for (let x = 2; x + w < W - 2; x += 4)
            if (!(I[(y + h) * (W + 1) + x + w] - I[y * (W + 1) + x + w] - I[(y + h) * (W + 1) + x] +
                    I[y * (W + 1) + x])) {
                F = [ x, y, w, h ];
                break;
            }
    if (F)
        break;
}
if (!F)
    throw Error('no free texture space');
// profile: radius, height above the surface, texture row 0..1
const PR =
          [
              [ RO, 0, .4 ], [ R * 1.22, R * .2, .5 ], [ R * 1.02, R * .12, .58 ], [ R * .9, -R * .5, .7 ],
              [ R * .75, -S.depth * .6, .85 ], [ R * .6, -S.depth, .97 ]
          ],
      rowR = r => .4 * (RM - r) / (RM - RO), N = 28, mg = 4,
      UV = (a, v) => [(F[0] + mg + a / 6.28318531 * (F[2] - 2 * mg)) / W, (F[1] + mg + v * (F[3] - 2 * mg)) / H];
const smp = uv => {
    const x = Math.min(W - 1, Math.max(0, Math.floor(uv[0] * W))),
          y = Math.min(H - 1, Math.max(0, Math.floor(uv[1] * H))), i = (y * W + x) * T.ch;
    return [ T.px[i], T.px[i + 1], T.px[i + 2] ];
};
const px = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++)
    for (let q = 0; q < 3; q++)
        px[i * 3 + q] = T.px[i * T.ch + q];
for (let y = 0; y < F[3]; y++)
    for (let x = 0; x < F[2]; x++) {
        const a = (x - mg) / (F[2] - 2 * mg) * 6.28318531, v = Math.max(0, Math.min(1, (y - mg) / (F[3] - 2 * mg))),
              r = v < .4 ? RM - (RM - RO) * v / .4 : RO * (1 - .35 * (v - .4) / .6),
              h = hit(Math.cos(a) * r, Math.sin(a) * r);
        let q = h ? smp(h.uv) : [ 120, 110, 100 ], g = 1;
        if (v > .36 && v <= .5)
            g = 1 + .28 * (v - .36) / .14;
        else if (v > .5 && v <= .6)
            g = 1.28 - .75 * (v - .5) / .1;
        else if (v > .6)
            g = Math.max(.05, .53 - .48 * (v - .6) / .2);
        for (let k = 0; k < 3; k++)
            px[((F[1] + y) * W + F[0] + x) * 3 + k] = Math.min(255, q[k] * g);
    }
fs.writeFileSync(to, png(W, H, px));
const
    V = o.verts,
    wn = (x, y) =>
        V[P.reduce((m, i) => Math.hypot(Q[i][0] - x, Q[i][1] - y) < Math.hypot(Q[m][0] - x, Q[m][1] - y) ? i : m, P[0])]
            .w.map(e => e.slice()),
    add = (p, uv, w) => {
        V.push({p, uv, w});
        return V.length - 1;
    };
const NF = [], tri = (a, b, d) => {
    const p = [ a, b, d ].map(i => L(V[i].p));
    if (ORI < 0)
        NF.push([ a, d, b ]);
    else
        NF.push([ a, b, d ]);
};
let s0 = 0;
for (const f of kill) {
    const p = f.map(i => Q[i]);
    s0 += (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
}
const ORI = Math.sign(s0);
const ring = PR.map(([ r, h, v ]) => Array.from({length : N + 1}, (_, n) => {
    const a = n / N * 6.28318531, x = Math.cos(a) * r, y = Math.sin(a) * r,
          b = hit(Math.cos(a) * RO, Math.sin(a) * RO).z, m = hit(x, y);
    return add(G([ x, y, (r >= R ? m.z : b * .3 + hit(0, 0).z * .7) + h ]), UV(a, v), wn(x, y));
}));
const nl = P.length;
let sN = 0;
P.forEach((i, n) => {
    if (ang(i) < ang(P[sN]))
        sN = n;
});
const LP = [];
for (let n = 0; n <= nl; n++) {
    const i = P[(sN + n) % nl], a = ang(i) + (n === nl ? 6.28318531 : 0);
    LP.push([
        a,
        add(V[i].p.slice(), UV(Math.min(a, 6.28318531), rowR(Math.hypot(Q[i][0], Q[i][1]))), V[i].w.map(e => e.slice()))
    ]);
}
let a = 0, b = 0;
while (a < nl || b < N) {
    const na = a < nl ? LP[a + 1][0] : 1e9, nb = b < N ? (b + 1) / N * 6.28318531 : 1e9;
    if (na <= nb) {
        tri(LP[a][1], LP[a + 1][1], ring[0][b]);
        a++;
    } else {
        tri(LP[a][1], ring[0][b + 1], ring[0][b]);
        b++;
    }
}
for (let r = 0; r + 1 < ring.length; r++)
    for (let n = 0; n < N; n++) {
        tri(ring[r][n], ring[r][n + 1], ring[r + 1][n + 1]);
        tri(ring[r][n], ring[r + 1][n + 1], ring[r + 1][n]);
    }
const e = ring[ring.length - 1], ce = add(G([ 0, 0, hit(0, 0).z - S.depth * 1.02 ]), UV(3.14, 1), wn(0, 0));
for (let n = 0; n < N; n++)
    tri(e[n], e[n + 1], ce);
o.faces = o.faces.filter(f => !kill.has(f)).concat(NF);
const w = writeObject(o);
fs.writeFileSync(out, Buffer.concat(c.map((x, k) => k >= at[bi] && k < at[bi] + 4 ? w[x.type] : x.raw)));
console.log(
    'usuniete', kill.size, 'petla', nl, 'nowe', NF.length, 'pasek tekstury', F.join(), 'promien petli', RM.toFixed(2));
