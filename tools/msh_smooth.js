// Gorky 17 .msh smoother: Loop subdivision of skinned meshes (keeps UVs and bone weights, so animations still work).
// Usage: node msh_smooth.js <in.msh> <out.msh> [levels=1] [--obj] (--obj also writes <out>.obj before/after for preview)
// .msh = chunks [u32 size][u32 type][...]; per object: 2 (marker), 3 name, 9 texture,
//   4 verts {x,y,z,u,v:f32, id:u16} (22 B), 5 per-vertex {start,end:u32} into chunk 7,
//   6 faces {a,b,c:u16}, 7 influences {bone:u32, weight%:f32}
'use strict';
const fs = require('fs');

function readChunks(b) {
    const out = [];
    let p = 0;
    while (p + 8 <= b.length) {
        const size = b.readUInt32LE(p), type = b.readUInt32LE(p + 4);
        if (size < 8 || p + size > b.length)
            throw new Error('bad chunk at ' + p);
        out.push({type, raw : b.subarray(p, p + size)});
        p += size;
    }
    if (p !== b.length)
        throw new Error('trailing bytes');
    return out;
}

const chunk = (type, count, body) => {
    const h = Buffer.alloc(12);
    h.writeUInt32LE(12 + body.length, 0);
    h.writeUInt32LE(type, 4);
    h.writeUInt32LE(count, 8);
    return Buffer.concat([ h, body ]);
};

function parseObject(c4, c5, c6, c7) {
    const n = c4.readUInt32LE(8), verts = [];
    for (let i = 0; i < n; i++) {
        const o = 12 + i * 22;
        verts.push({
            p : [ c4.readFloatLE(o), c4.readFloatLE(o + 4), c4.readFloatLE(o + 8) ],
            uv : [ c4.readFloatLE(o + 12), c4.readFloatLE(o + 16) ]
        });
    }
    const infl = [];
    const ni = c7.readUInt32LE(8);
    for (let i = 0; i < ni; i++)
        infl.push([ c7.readUInt32LE(12 + i * 8), c7.readFloatLE(16 + i * 8) ]);
    for (let i = 0; i < n; i++) {
        const s = c5.readUInt32LE(12 + i * 8), e = c5.readUInt32LE(16 + i * 8);
        verts[i].w = infl.slice(s, e);
    }
    const faces = [];
    const nf = c6.readUInt32LE(8);
    for (let i = 0; i < nf; i++)
        faces.push([ 0, 2, 4 ].map(k => c6.readUInt16LE(12 + i * 6 + k)));
    const maxInfl = Math.max(...verts.map(v => v.w.length));
    return {verts, faces, maxInfl};
}

// weights as Map bone->weight; combine with coefficients
function mixW(list, maxInfl) {
    const m = new Map();
    for (const [w, c] of list)
        for (const [bone, val] of w)
            m.set(bone, (m.get(bone) || 0) + val * c);
    let arr = [...m.entries() ].filter(e => e[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, maxInfl);
    const sum = arr.reduce((s, e) => s + e[1], 0);
    arr = arr.map(([ b, v ]) => [b, v * 100 / sum]);
    return arr;
}

const mixP = list => {
    const r = [ 0, 0, 0 ];
    for (const [p, c] of list)
        for (let k = 0; k < 3; k++)
            r[k] += p[k] * c;
    return r;
};

function subdivide(obj, opts = {}) {
    const {verts, faces, maxInfl} = obj;
    // weld by position -> topology
    const key = p => p.map(x => Math.round(x * 1e4)).join(',');
    const posIdx = new Map(), P = [], W = [], vp = [];
    verts.forEach(v => {
        const k = key(v.p);
        let i = posIdx.get(k);
        if (i === undefined) {
            i = P.length;
            posIdx.set(k, i);
            P.push(v.p);
            W.push(v.w);
        }
        vp.push(i);
    });
    const F = faces.map(f => ({v : f.map(i => vp[i]), uv : f.map(i => verts[i].uv)}))
                  .filter(f => f.v[0] !== f.v[1] && f.v[1] !== f.v[2] && f.v[0] !== f.v[2]);
    const domBone = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0];
    const H = W.map(w => !!(opts.sharpBones && opts.sharpBones.has(domBone(w))));
    const SO = W.map(w => !!(opts.softBones && opts.softBones.has(domBone(w))));
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const FN = F.map(f => {
        const u = sub(P[f.v[1]], P[f.v[0]]), v = sub(P[f.v[2]], P[f.v[0]]);
        const n = [ u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0] ];
        const l = Math.hypot(...n) || 1;
        return n.map(x => x / l);
    });
    const cosLim = opts.crease ? Math.cos(opts.crease * Math.PI / 180) : -2;
    // edges
    const ek = (a, b) => a < b ? a + '_' + b : b + '_' + a, E = new Map();
    F.forEach((f, fi) => {
        for (let k = 0; k < 3; k++) {
            const a = f.v[k], b = f.v[(k + 1) % 3], c = f.v[(k + 2) % 3], id = ek(a, b);
            if (!E.has(id))
                E.set(id, {a, b, opp : [], fl : []});
            E.get(id).opp.push(c);
            E.get(id).fl.push(fi);
        }
    });
    for (const e of E.values())
        e.sharp = e.opp.length !== 2 || (H[e.a] && H[e.b]) ||
                  (e.fl.length === 2 && !(SO[e.a] || SO[e.b]) &&
                      FN[e.fl[0]].reduce((s, x, k) => s + x * FN[e.fl[1]][k], 0) < cosLim);
    // new edge points
    const NP = P.map(p => p), NW = W.map(w => w), edgePt = new Map();
    for (const [id, e] of E) {
        const mask = !e.sharp ? [ [ e.a, 3 / 8 ], [ e.b, 3 / 8 ], [ e.opp[0], 1 / 8 ], [ e.opp[1], 1 / 8 ] ]
                              : [ [ e.a, 1 / 2 ], [ e.b, 1 / 2 ] ];
        edgePt.set(id, NP.length);
        NP.push(mixP(mask.map(([ i, c ]) => [P[i], c])));
        NW.push(mixW(mask.map(([ i, c ]) => [W[i], c]), maxInfl));
    }
    // move old vertices
    const nbr = P.map(() => new Set()), bnd = P.map(() => []);
    for (const e of E.values()) {
        nbr[e.a].add(e.b);
        nbr[e.b].add(e.a);
        if (e.sharp) {
            bnd[e.a].push(e.b);
            bnd[e.b].push(e.a);
        }
    }
    for (let i = 0; i < P.length; i++) {
        let mask;
        if (H[i])
            continue;
        if (bnd[i].length === 0 && nbr[i].size >= 3) {
            const n = nbr[i].size, beta = n === 3 ? 3 / 16 : 3 / (8 * n);
            mask = [ [ i, 1 - n * beta ], ...[...nbr[i]].map(j => [j, beta]) ];
        } else if (bnd[i].length === 2)
            mask = [ [ i, 3 / 4 ], [ bnd[i][0], 1 / 8 ], [ bnd[i][1], 1 / 8 ] ];
        else
            continue; // corner / non-manifold: keep
        NP[i] = mixP(mask.map(([ j, c ]) => [P[j], c]));
        NW[i] = mixW(mask.map(([ j, c ]) => [W[j], c]), maxInfl);
    }
    // new faces (each -> 4), uv per corner
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const NF = [];
    for (const f of F) {
        const [a, b, c] = f.v, [ ua, ub, uc ] = f.uv;
        const ab = edgePt.get(ek(a, b)), bc = edgePt.get(ek(b, c)), ca = edgePt.get(ek(c, a));
        const uab = mid(ua, ub), ubc = mid(ub, uc), uca = mid(uc, ua);
        NF.push([ [ a, ua ], [ ab, uab ], [ ca, uca ] ], [ [ ab, uab ], [ b, ub ], [ bc, ubc ] ],
            [ [ ca, uca ], [ bc, ubc ], [ c, uc ] ], [ [ ab, uab ], [ bc, ubc ], [ ca, uca ] ]);
    }
    // render vertices = unique (pos, uv)
    const rv = new Map(), outV = [], outF = [];
    for (const f of NF)
        outF.push(f.map(([ pi, uv ]) => {
            const k = pi + ':' + uv.map(x => Math.round(x * 1e5)).join(',');
            let i = rv.get(k);
            if (i === undefined) {
                i = outV.length;
                rv.set(k, i);
                outV.push({p : NP[pi], uv, w : NW[pi]});
            }
            return i;
        }));
    return {verts : outV, faces : outF, maxInfl};
}

function relax(obj, softBones, iters) {
    const domBone = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0];
    const key = p => p.map(x => Math.round(x * 1e4)).join(','), idx = new Map(), P = [], soft = [], vp = [];
    obj.verts.forEach(v => {
        const k = key(v.p);
        let i = idx.get(k);
        if (i === undefined) {
            i = P.length;
            idx.set(k, i);
            P.push(v.p.slice());
            soft.push(softBones.has(domBone(v.w)));
        } else if (!softBones.has(domBone(v.w)))
            soft[i] = false;
        vp.push(i);
    });
    const nb = P.map(() => new Set()), ec = new Map();
    for (const f of obj.faces)
        for (let k = 0; k < 3; k++) {
            const a = vp[f[k]], b = vp[f[(k + 1) % 3]];
            if (a === b)
                continue;
            nb[a].add(b);
            nb[b].add(a);
            const id = a < b ? a + '_' + b : b + '_' + a;
            ec.set(id, (ec.get(id) || 0) + 1);
        }
    const fixed = P.map((_, i) => !soft[i] || [...nb[i] ].some(j => !soft[j]));
    for (const [id, c] of ec)
        if (c !== 2) {
            const [a, b] = id.split('_').map(Number);
            fixed[a] = fixed[b] = true;
        }
    const step = lam => {
        const Q = P.map(p => p.slice());
        for (let i = 0; i < P.length; i++) {
            if (fixed[i] || !nb[i].size)
                continue;
            const m = [ 0, 0, 0 ];
            for (const j of nb[i])
                for (let k = 0; k < 3; k++)
                    m[k] += P[j][k] / nb[i].size;
            for (let k = 0; k < 3; k++)
                Q[i][k] = P[i][k] + lam * (m[k] - P[i][k]);
        }
        for (let i = 0; i < P.length; i++)
            P[i] = Q[i];
    };
    for (let t = 0; t < iters; t++) {
        step(0.5);
        step(-0.53);
    }
    obj.verts.forEach((v, i) => { v.p = P[vp[i]].slice(); });
    return obj;
}

function roundRegion(obj, bone, alpha, box) {
    const domBone = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0];
    const hv = obj.verts.filter(v => domBone(v.w) === bone);
    if (!hv.length)
        return obj;
    const lo = box ? box.lo : [ 0, 1, 2 ].map(k => Math.min(...hv.map(v => v.p[k]))),
          hi = box ? box.hi : [ 0, 1, 2 ].map(k => Math.max(...hv.map(v => v.p[k])));
    const c = lo.map((l, k) => (l + hi[k]) / 2), R = lo.map((l, k) => (hi[k] - l) / 2 * 1.02), h = hi[1] - lo[1];
    const sm = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
    for (const v of obj.verts) {
        const p = v.p, q = [ 0, 1, 2 ].map(k => (p[k] - c[k]) / R[k]);
        if (Math.abs(q[0]) > 1.15 || Math.abs(q[2]) > 1.15 || p[1] < lo[1] - 0.01)
            continue;
        const r = Math.hypot(...q);
        if (r < 1e-6)
            continue;
        const a = alpha * sm((p[1] - lo[1]) / (0.3 * h)), r2 = Math.hypot(q[0], q[2]);
        const top = box && box.top ? box.top : hi[1], yn = (p[1] - c[1]) / (top - c[1]),
              dome = yn > 0.55 ? Math.sqrt(Math.max(0.35, 1 - ((yn - 0.55) / 0.5) ** 2)) : 1;
        const f = (1 - a) + a * dome / Math.max(r2, 1);
        v.p = [ c[0] + (p[0] - c[0]) * f, p[1], c[2] + (p[2] - c[2]) * f ];
    }
    const key = p => p.map(x => Math.round(x * 1e3)).join(','), id = new Map(), par = [];
    const find = x => {
        while (par[x] !== x)
            x = par[x] = par[par[x]];
        return x;
    };
    const vi = obj.verts.map(v => {
        const k = key(v.p);
        if (!id.has(k)) {
            id.set(k, par.length);
            par.push(par.length);
        }
        return id.get(k);
    });
    for (const f of obj.faces) {
        const a = find(vi[f[0]]);
        for (let k = 1; k < 3; k++) {
            const b = find(vi[f[k]]);
            if (a !== b)
                par[b] = a;
        }
    }
    const comp = new Map();
    obj.verts.forEach((v, i) => {
        if (domBone(v.w) !== bone)
            return;
        const r = find(vi[i]);
        if (!comp.has(r))
            comp.set(r, []);
        comp.get(r).push(i);
    });
    const parts = [...comp.values() ].sort((x, y) => y.length - x.length);
    if (parts.length < 2)
        return obj;
    const face = parts[0], hr = i => Math.hypot((obj.verts[i].p[0] - c[0]) / R[0], (obj.verts[i].p[2] - c[2]) / R[2]);
    for (const part of parts.slice(1)) {
        const all = obj.verts.map((v, i) => i).filter(i => find(vi[i]) === find(vi[part[0]]));
        const yMin = Math.min(...all.map(i => obj.verts[i].p[1]));
        if (yMin < c[1])
            continue;
        const near = (ids, y) => ids.filter(i => Math.abs(obj.verts[i].p[1] - y) < 0.25 * R[1]);
        const rf = Math.max(...near(face, yMin + 0.1 * R[1]).map(hr), 0),
              rp = Math.max(...near(all, yMin + 0.1 * R[1]).map(hr), 0);
        if (!rf || rp <= rf)
            continue;
        const k = (rf * 1.03) / rp;
        for (const i of all) {
            const p = obj.verts[i].p;
            obj.verts[i].p = [ c[0] + (p[0] - c[0]) * k, p[1], c[2] + (p[2] - c[2]) * k ];
        }
        console.error(`czapa: ${all.length} wierzch., zwezona x${k.toFixed(2)}`);
    }
    return obj;
}

function writeObject(obj) {
    const n = obj.verts.length;
    if (n > 65535)
        throw new Error('too many vertices');
    const b4 = Buffer.alloc(n * 22), b5 = Buffer.alloc(n * 8), infl = [];
    obj.verts.forEach((v, i) => {
        const o = i * 22;
        v.p.forEach((x, k) => b4.writeFloatLE(x, o + k * 4));
        b4.writeFloatLE(v.uv[0], o + 12);
        b4.writeFloatLE(v.uv[1], o + 16);
        b4.writeUInt16LE(i, o + 20);
        b5.writeUInt32LE(infl.length, i * 8);
        for (const w of v.w)
            infl.push(w);
        b5.writeUInt32LE(infl.length, i * 8 + 4);
    });
    const b6 = Buffer.alloc(obj.faces.length * 6);
    obj.faces.forEach((f, i) => f.forEach((x, k) => b6.writeUInt16LE(x, i * 6 + k * 2)));
    const b7 = Buffer.alloc(infl.length * 8);
    infl.forEach(([ bone, w ], i) => {
        b7.writeUInt32LE(bone, i * 8);
        b7.writeFloatLE(w, i * 8 + 4);
    });
    return {
        4 : chunk(4, n, b4),
        5 : chunk(5, n, b5),
        6 : chunk(6, obj.faces.length, b6),
        7 : chunk(7, infl.length, b7)
    };
}

function toObj(objs) {
    let s = '', base = 1;
    for (const [k, o] of objs.entries()) {
        s += `usemtl t${k}\n`;
        for (const v of o.verts)
            s += `v ${v.p.join(' ')}\n`;
        for (const v of o.verts)
            s += `vt ${v.uv[0]} ${1 - v.uv[1]}\n`;
        for (const f of o.faces)
            s += 'f ' + f.map(i => `${i + base}/${i + base}`).join(' ') + '\n';
        base += o.verts.length;
    }
    return s;
}

if (require.main === module) {
    const [inp, out, lv = '1'] = process.argv.slice(2), levels = parseInt(lv), wantObj = process.argv.includes('--obj');
    const arg = k => {
        const i = process.argv.indexOf(k);
        return i > 0 ? process.argv[i + 1] : null;
    };
    const opts = {
        crease : arg('--crease') ? +arg('--crease') : 0,
        sharpBones : arg('--sharp') ? new Set(arg('--sharp').split(',').map(Number)) : null,
        softBones : arg('--soft') ? new Set(arg('--soft').split(',').map(Number)) : null
    };
    const RELAX = +(arg('--relax') || 0), ROUND = arg('--round') ? arg('--round').split(',').map(Number) : null;
    const ch = readChunks(fs.readFileSync(inp)), res = [], before = [], after = [];
    let BOX = null;
    if (ROUND) {
        const dom = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0];
        let best = [], topY = -1e9;
        for (let i = 0; i < ch.length; i++)
            if (ch[i].type === 4 && ch[i + 1]?.type === 5 && ch[i + 2]?.type === 6 && ch[i + 3]?.type === 7) {
                let o = parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw);
                for (let l = 0; l < levels; l++)
                    o = subdivide(o, opts);
                const hv = o.verts.filter(v => dom(v.w) === ROUND[0]);
                if (hv.length > best.length)
                    best = hv;
                for (const v of hv)
                    topY = Math.max(topY, v.p[1]);
                i += 3;
            }
        if (best.length)
            BOX = {
                lo : [ 0, 1, 2 ].map(k => Math.min(...best.map(v => v.p[k]))),
                hi : [ 0, 1, 2 ].map(k => Math.max(...best.map(v => v.p[k])))
            },
            BOX.top = topY;
    }
    for (let i = 0; i < ch.length; i++) {
        if (ch[i].type === 4 && ch[i + 1]?.type === 5 && ch[i + 2]?.type === 6 && ch[i + 3]?.type === 7) {
            let obj = parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw);
            before.push(obj);
            for (let l = 0; l < levels; l++)
                obj = subdivide(obj, opts);
            if (RELAX && opts.softBones)
                obj = relax(obj, opts.softBones, RELAX);
            if (ROUND)
                obj = roundRegion(obj, ROUND[0], ROUND[1], BOX);
            after.push(obj);
            const w = writeObject(obj);
            res.push(w[4], w[5], w[6], w[7]);
            i += 3;
            console.log(`obiekt: ${before.at(-1).verts.length} wierzch./${before.at(-1).faces.length} tr. -> ${
                obj.verts.length}/${obj.faces.length}, max wplywow kosci ${obj.maxInfl}`);
        } else
            res.push(ch[i].raw);
    }
    fs.writeFileSync(out, Buffer.concat(res));
    if (wantObj) {
        fs.writeFileSync(out + '.before.obj', toObj(before));
        fs.writeFileSync(out + '.after.obj', toObj(after));
    }
}
module.exports = {
    readChunks,
    parseObject,
    subdivide,
    writeObject,
    relax
};
