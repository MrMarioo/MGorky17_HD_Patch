// Adds biomechanical parts to the Gorky 17 sphinx: back spikes, head crest, haunch spikes, claws, tail blade.
// Every new vertex copies the bone weights of the body vertex it grows from, so animations keep working.
// Usage: node msh_spikes.js <orig.msh> <out.msh> [smoothLevels=2] [--scale 1]
'use strict';
const fs = require('fs');
const {readChunks, parseObject, subdivide, writeObject} = require('./msh_smooth.js');

const args = process.argv.slice(2), [ inp, out ] = args, levels = parseInt(args[2] ?? '2');
const UVR = args.includes('--uvrect') ? args[args.indexOf('--uvrect') + 1].split(',').map(Number) : null;
const UVF = args.includes('--uv') ? args[args.indexOf('--uv') + 1].split(',').map(Number) : null;
const LITE = args.includes('--lite');
const SC = +(args.includes('--scale') ? args[args.indexOf('--scale') + 1] : 1);
const ch = readChunks(fs.readFileSync(inp));
const i4 = ch.findIndex(c => c.type === 4);
let obj = parseObject(ch[i4].raw, ch[i4 + 1].raw, ch[i4 + 2].raw, ch[i4 + 3].raw);
const orig = obj;
for (let l = 0; l < levels; l++)
    obj = subdivide(obj);
const bc = ch.find(c => c.type === 1), bones = [];
for (let i = 0; i < bc.raw.readUInt32LE(8); i++)
    bones.push([ 0, 1, 2 ].map(k => bc.raw.readFloatLE(12 + i * 12 + k * 4)));

const V = obj.verts, F = obj.faces;
const add = (a, b) => a.map((x, k) => x + b[k]), sub = (a, b) => a.map((x, k) => x - b[k]),
      mul = (a, s) => a.map(x => x * s);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => {
    const l = Math.hypot(...a) || 1;
    return a.map(x => x / l);
};
const dom = v => v.w[0][0];

// winding convention of the original mesh (outward normal = cross(b-a,c-a) * WS)
{
    const cen = mul(orig.verts.reduce((s, v) => add(s, v.p), [ 0, 0, 0 ]), 1 / orig.verts.length);
    let pos = 0, neg = 0;
    for (const f of orig.faces) {
        const [a, b, c] = f.map(i => orig.verts[i].p), n = cross(sub(b, a), sub(c, a)),
                     fc = mul(add(add(a, b), c), 1 / 3);
        dot(n, sub(fc, cen)) > 0 ? pos++ : neg++;
    }
    global.WS = pos >= neg ? 1 : -1;
    console.log('winding', pos, neg, '->', WS);
}
// vertex normals
const VN = V.map(() => [0, 0, 0]);
for (const f of F) {
    const [a, b, c] = f.map(i => V[i].p), n = mul(cross(sub(b, a), sub(c, a)), WS);
    f.forEach(i => { VN[i] = add(VN[i], n); });
}
const posKey = p => p.map(x => Math.round(x * 1e3)).join(',');
{
    const acc = new Map();
    V.forEach((v, i) => {
        const k = posKey(v.p);
        acc.set(k, add(acc.get(k) || [ 0, 0, 0 ], VN[i]));
    });
    V.forEach((v, i) => { VN[i] = norm(acc.get(posKey(v.p))); });
}

let added = 0;

// cone: base ring of `sides` verts around base point, tip; flat=lateral squash for blades
function cone(vi, dir, len, rad, opts = {}) {
    const base = V[vi], sides = LITE ? 3 : (opts.sides || 4), d = norm(dir),
          bw = LITE ? [ [ base.w[0][0], 100 ] ] : base.w;
    const b0 = add(base.p, mul(VN[vi], -rad * 0.8)); // sink into body
    let u = norm(cross(d, Math.abs(d[1]) < 0.9 ? [ 0, 1, 0 ] : [ 1, 0, 0 ]));
    const w = cross(d, u);
    if (opts.flatAxis) {
        u = norm(sub(opts.flatAxis, mul(d, dot(opts.flatAxis, d))));
    }
    const w2 = cross(d, u), ring = [];
    for (let s = 0; s < sides; s++) {
        const a = 2 * Math.PI * s / sides, ru = rad * (opts.flat ? 1 : 1), rw = rad * (opts.flat ? opts.flat : 1);
        ring.push(add(b0, add(mul(u, Math.cos(a) * ru), mul(w2, Math.sin(a) * rw))));
    }
    const tip = add(b0, mul(d, len + rad * 0.8));
    const uv0 = UVF ? [ UVF[0], UVF[1] ] : base.uv,
          uvT = UVF ? [ UVF[2], UVF[3] ] : [ Math.min(0.999, uv0[0] + 0.004), Math.min(0.999, uv0[1] + 0.004) ];
    const ri = ring.map((p, s) => {
        V.push({p, uv : UVR ? [ UVR[0] + (UVR[2] - UVR[0]) * s / (sides - 1), UVR[1] ] : uv0, w : bw});
        return V.length - 1;
    });
    V.push({p : tip, uv : UVR ? [ (UVR[0] + UVR[2]) / 2, UVR[3] ] : uvT, w : bw});
    const ti = V.length - 1;
    for (let s = 0; s < sides; s++) {
        let f = [ ri[s], ri[(s + 1) % sides], ti ];
        const [a, b, c] = f.map(i => V[i].p), n = mul(cross(sub(b, a), sub(c, a)), WS),
                     fc = mul(add(add(a, b), c), 1 / 3);
        if (dot(n, sub(fc, add(b0, mul(d, len * 0.3)))) < 0)
            f = [ f[0], f[2], f[1] ];
        F.push(f);
    }
    added++;
}

function horn(vi, dir, len, rad, bend, opts = {}) {
    const base = V[vi], sides = LITE ? 3 : (opts.sides || 5), segs = LITE ? 1 : (opts.segs || 3), d = norm(dir),
          bw = LITE ? [ [ base.w[0][0], 100 ] ] : base.w;
    const bd = bend ? norm(sub(bend, mul(d, dot(bend, d)))) : [ 0, 0, 0 ], k = opts.curve ?? 0.45;
    const b0 = add(base.p, mul(VN[vi], -rad * 0.8));
    const pt = t => add(add(b0, mul(d, len * t)), mul(bd, len * k * t * t));
    const tan = t => norm(add(d, mul(bd, 2 * k * t)));
    const rings = [];
    for (let r = 0; r < segs; r++) {
        const t = r / segs, c = pt(t), tg = tan(t);
        let u = norm(cross(tg, Math.abs(tg[1]) < 0.9 ? [ 0, 1, 0 ] : [ 1, 0, 0 ]));
        if (opts.flatAxis)
            u = norm(sub(opts.flatAxis, mul(tg, dot(opts.flatAxis, tg))));
        const w2 = cross(tg, u), rr = rad * Math.pow(1 - t, opts.taper ?? 0.9), ring = [];
        for (let q = 0; q < sides; q++) {
            const a = 2 * Math.PI * q / sides,
                  p = add(c, add(mul(u, Math.cos(a) * rr), mul(w2, Math.sin(a) * rr * (opts.flat || 1))));
            V.push({
                p,
                uv : UVR ? [ UVR[0] + (UVR[2] - UVR[0]) * q / (sides - 1), UVR[1] + (UVR[3] - UVR[1]) * t ] : base.uv,
                w : bw
            });
            ring.push(V.length - 1);
        }
        rings.push({ring, c});
    }
    const tipP = pt(1);
    V.push({p : tipP, uv : UVR ? [ (UVR[0] + UVR[2]) / 2, UVR[3] ] : base.uv, w : bw});
    const ti = V.length - 1;
    const face = (f, axis) => {
        const [a, b, c] = f.map(i => V[i].p), n = mul(cross(sub(b, a), sub(c, a)), WS),
                     fc = mul(add(add(a, b), c), 1 / 3);
        if (dot(n, sub(fc, axis)) < 0)
            f = [ f[0], f[2], f[1] ];
        F.push(f);
    };
    for (let r = 0; r < segs; r++) {
        const A = rings[r].ring, nx = r + 1 < segs ? rings[r + 1] : null;
        for (let q = 0; q < sides; q++) {
            const q2 = (q + 1) % sides;
            if (nx) {
                const ax = mul(add(rings[r].c, nx.c), 0.5);
                face([ A[q], A[q2], nx.ring[q2] ], ax);
                face([ A[q], nx.ring[q2], nx.ring[q] ], ax);
            } else
                face([ A[q], A[q2], ti ], mul(add(rings[r].c, tipP), 0.5));
        }
    }
    added++;
}

const V2 = args.includes('--v2');
const nV0 = V.length, idx = [...Array(nV0).keys() ];
const BACK = [ 0, 0, -1 ], UP = [ 0, 1, 0 ];
if (V2) {
    const spine = new Set([ 0, 1, 2, 10, 11, 12, 13 ]);
    const zmin = Math.min(...idx.filter(i => spine.has(dom(V[i]))).map(i => V[i].p[2]));
    const slice = z => idx.filter(i => spine.has(dom(V[i])) && Math.abs(V[i].p[2] - z) < 0.22);
    let k = 0;
    for (let z = 3.2; z > zmin + 0.4; z -= 0.42, k++) {
        const c = slice(z);
        if (!c.length)
            continue;
        const top = c.reduce((a, b) => V[a].p[1] > V[b].p[1] ? a : b), t = (3.2 - z) / (3.2 - zmin);
        horn(top, add(BACK, mul(UP, 0.25)), SC * (0.55 - 0.3 * t), SC * (0.42 - 0.25 * t), UP,
            {sides : 4, segs : 2, flat : 0.18, flatAxis : [ 1, 0, 0 ], curve : 0.15, taper : 0.5});
        if (t < 0.5 || k % 2 === 0)
            horn(top, add(UP, mul(BACK, 0.35 + t * 0.5)), SC * (t < 0.3 ? 0.9 + t * 1.6 : 1.4 * (1 - t) + 0.3),
                SC * (0.17 + 0.1 * (1 - t)), BACK, {curve : 0.4});
        if (t > 0.45)
            for (const sx of [-1, 1]) {
                const side = c.reduce((a, b) => (V[a].p[0] * sx > V[b].p[0] * sx ? a : b));
                horn(side, add(add([ sx, 0, 0 ], mul(BACK, 0.9)), mul(UP, 0.25)), SC * 0.5 * (1.2 - t), SC * 0.08, BACK,
                    {sides : 4, segs : 2});
            }
    }
    const head = idx.filter(i => dom(V[i]) === 3).sort((a, b) => V[b].p[1] - V[a].p[1]);
    const picked = [];
    for (const i of head) {
        if (picked.every(j => Math.hypot(...sub(V[i].p, V[j].p)) > 0.3))
            picked.push(i);
        if (picked.length === 5)
            break;
    }
    picked.forEach((vi, n) => horn(vi, add(add(UP, mul(BACK, 0.9)), mul(VN[vi], 0.5)),
                       SC * [ 1.7, 1.2, 0.9, 0.6, 0.6 ][n], SC * 0.22, BACK, {curve : 0.3}));
    for (const b of [14, 17, 4, 7]) {
        const c = idx.filter(i => dom(V[i]) === b).sort((a, z) => V[z].p[1] - V[a].p[1]);
        const pk = [];
        for (const i of c) {
            if (pk.every(j => Math.hypot(...sub(V[i].p, V[j].p)) > 0.35))
                pk.push(i);
            if (pk.length === 2)
                break;
        }
        pk.forEach((vi, n) => horn(vi, add(add(UP, mul(BACK, 0.8)), mul(VN[vi], 0.7)), SC * (0.95 - n * 0.2), SC * 0.13,
                       BACK, {curve : 0.45}));
    }
    for (const [leaf, parent] of [[ 6, 5 ], [ 9, 8 ], [ 16, 15 ], [ 19, 18 ]]) {
        const c = idx.filter(i => dom(V[i]) === leaf);
        if (!c.length)
            continue;
        const pp = bones[parent],
              tip = c.reduce((a, b) => Math.hypot(...sub(V[a].p, pp)) > Math.hypot(...sub(V[b].p, pp)) ? a : b);
        let fwd = sub(V[tip].p, pp);
        fwd[1] = 0;
        fwd = norm(fwd);
        const side = norm(cross(UP, fwd));
        const near = c.filter(i => Math.hypot(...sub(V[i].p, V[tip].p)) < 0.5);
        [-1.5, -0.5, 0.5, 1.5].forEach(sv => {
            const vi = near.length ? near.reduce((a, b) => dot(sub(V[a].p, V[tip].p), side) * sv >
                                                                   dot(sub(V[b].p, V[tip].p), side) * sv
                                                               ? a
                                                               : b)
                                   : tip;
            horn(vi, add(add(fwd, mul(side, sv * 0.3)), mul(UP, 0.1)), SC * 0.6, SC * 0.07, mul(UP, -1),
                {sides : 4, curve : 0.7});
        });
    }
} else {
    // 1) back ridge spikes: highest vertex per z-slice among spine/tail vertices
    const spine = new Set([ 0, 1, 2, 10, 11, 12, 13 ]);
    const zmin = Math.min(...idx.filter(i => spine.has(dom(V[i]))).map(i => V[i].p[2]));
    const ridge = [];
    for (let z = 3.2; z > zmin + 0.4; z -= 0.42) {
        const c = idx.filter(i => spine.has(dom(V[i])) && Math.abs(V[i].p[2] - z) < 0.22);
        if (!c.length)
            continue;
        const top = c.reduce((a, b) => V[a].p[1] > V[b].p[1] ? a : b);
        ridge.push(top);
    }
    ridge.forEach((vi, k) => {
        const z = V[vi].p[2], t = (3.2 - z) / (3.2 - zmin); // 0 at neck .. 1 at tail tip
        const len = SC * (t < 0.35 ? 0.7 + t * 1.6 : 1.26 * (1 - t) + 0.25), rad = 0.1 + 0.08 * (1 - t);
        cone(vi, add(mul(UP, 1), mul(BACK, 0.55 + t * 0.5)), len, rad);
        // side spikes on the tail (serration)
        if (t > 0.45)
            for (const sx of [-1, 1]) {
                const c = idx.filter(i => spine.has(dom(V[i])) && Math.abs(V[i].p[2] - z) < 0.22);
                const side = c.reduce((a, b) => (V[a].p[0] * sx > V[b].p[0] * sx ? a : b));
                cone(side, add(add([ sx, 0, 0 ], mul(BACK, 0.9)), mul(UP, 0.2)), SC * 0.45 * (1.2 - t), 0.06);
            }
    });
    // 2) head crest: top vertices of head bone (3)
    {
        const head = idx.filter(i => dom(V[i]) === 3).sort((a, b) => V[b].p[1] - V[a].p[1]);
        const picked = [];
        for (const i of head) {
            if (picked.every(j => Math.hypot(...sub(V[i].p, V[j].p)) > 0.35))
                picked.push(i);
            if (picked.length === 4)
                break;
        }
        picked.forEach(
            (vi, k) => cone(vi, add(add(UP, mul(BACK, 1.1)), mul(VN[vi], 0.4)), SC * (1.1 - k * 0.15), 0.12));
    }
    // 3) haunch spikes: top of hind thighs (bones 14,17) and front shoulders (4,7)
    for (const b of [14, 17, 4, 7]) {
        const c = idx.filter(i => dom(V[i]) === b).sort((a, z) => V[z].p[1] - V[a].p[1]);
        const picked = [];
        for (const i of c) {
            if (picked.every(j => Math.hypot(...sub(V[i].p, V[j].p)) > 0.4))
                picked.push(i);
            if (picked.length === (b > 10 ? 2 : 1))
                break;
        }
        picked.forEach(vi => cone(vi, add(add(UP, mul(BACK, 0.8)), mul(VN[vi], 0.6)), SC * 0.75, 0.1));
    }
    // 4) claws on each foot (leaf bones), pointing along the foot + down
    for (const [leaf, parent] of [[ 6, 5 ], [ 9, 8 ], [ 16, 15 ], [ 19, 18 ]]) {
        const c = idx.filter(i => dom(V[i]) === leaf);
        if (!c.length)
            continue;
        const pp = bones[parent],
              tip = c.reduce((a, b) => Math.hypot(...sub(V[a].p, pp)) > Math.hypot(...sub(V[b].p, pp)) ? a : b);
        let fwd = sub(V[tip].p, pp);
        fwd[1] = 0;
        fwd = norm(fwd);
        const near = c.filter(i => Math.hypot(...sub(V[i].p, V[tip].p)) < 0.5)
                         .sort((a, b) => dot(V[b].p, fwd) - dot(V[a].p, fwd));
        const side = norm(cross(UP, fwd));
        [-1, 0, 1].forEach((s, k) => {
            // base: near-tip vertex most to that side
            const vi =
                near.length
                    ? near.reduce(
                          (a, b) => dot(sub(V[a].p, V[tip].p), side) * s > dot(sub(V[b].p, V[tip].p), side) * s ? a : b)
                    : tip;
            cone(s === 0 ? tip : vi, add(add(fwd, mul(side, s * 0.45)), mul(UP, -0.55)), SC * 0.55, 0.07, {sides : 3});
        });
    }
}
// 5) tail blade: flat spike from the tail tip
{
    const t = idx.filter(i => [12, 13].includes(dom(V[i])));
    const tip = t.reduce((a, b) => V[a].p[2] < V[b].p[2] ? a : b);
    const dir = norm(sub(V[tip].p, bones[12]));
    cone(tip, dir, SC * 1.6, 0.28, {sides : 4, flat : 0.12, flatAxis : [ 1, 0, 0 ]});
}

console.log(`wplywy kosci: ${V.reduce((s, v) => s + v.w.length, 0)}`);
console.log(`cialo ${nV0} wierzch./${obj.faces.length - 0} tr.; dodano ${added} elementow; razem ${V.length} wierzch./${
    F.length} tr.`);
const w = writeObject(obj), res = [];
for (let i = 0; i < ch.length; i++) {
    if (i === i4) {
        res.push(w[4], w[5], w[6], w[7]);
        i += 3;
    } else
        res.push(ch[i].raw);
}
fs.writeFileSync(out, Buffer.concat(res));
let s = '';
for (const v of V)
    s += `v ${v.p.join(' ')}\n`;
for (const v of V)
    s += `vt ${v.uv[0]} ${1 - v.uv[1]}\n`;
for (const f of F)
    s += 'f ' + f.map(i => `${i + 1}/${i + 1}`).join(' ') + '\n';
fs.writeFileSync(out + '.obj', s);
