// Meshy/any GLB (single mesh, no rig) -> Gorky 17 .msh using the original model's skeleton.
//  - simplifies with meshoptimizer (UV seams kept), aligns to the original (height, feet, x/z centre),
//  - skin weights: closest point on the original mesh surface (all objects), barycentric mix of its weights,
//  - writes the new mesh into the largest original object; the other objects are collapsed to one point (hidden),
//    so chunk layout / object count stay identical to the original.
//  - also writes out.msh.after.obj (game coords + UVs) and out.msh.bones.obj (colour per dominant bone, for checking)
'use strict';
const fs = require('fs'), path = require('path');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const {MeshoptSimplifier} = require('meshoptimizer');
const argv = process.argv.slice(2), [ inp, origF, out ] = argv;
const arg = (k, d) => {
    const i = argv.indexOf(k);
    return i >= 0 ? argv[i + 1] : d;
};
const TRIS = +arg('--tris', 10000);

function loadGlb(file) {
    const b = fs.readFileSync(file), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)),
          bin = 20 + jl + 8;
    const view = i => {
        const v = j.bufferViews[i];
        return b.subarray(bin + (v.byteOffset || 0), bin + (v.byteOffset || 0) + v.byteLength);
    };
    const acc = i => {
        const a = j.accessors[i], v = j.bufferViews[a.bufferView], buf = view(a.bufferView).subarray(a.byteOffset || 0),
              n = {SCALAR : 1, VEC2 : 2, VEC3 : 3, VEC4 : 4}[a.type];
        const cs = {5126 : 4, 5125 : 4, 5123 : 2, 5121 : 1}[a.componentType], st = v.byteStride || cs * n,
              rd = {5126 : 'readFloatLE',
                  5125 : 'readUInt32LE',
                  5123 : 'readUInt16LE',
                  5121 : 'readUInt8'}[a.componentType];
        const o = new (a.componentType === 5126 ? Float32Array : Uint32Array)(a.count * n);
        for (let k = 0; k < a.count; k++)
            for (let c = 0; c < n; c++)
                o[k * n + c] = buf[rd](k * st + c * cs);
        return o;
    };
    const p = j.meshes[0].primitives[0];
    return {P : acc(p.attributes.POSITION), T : acc(p.attributes.TEXCOORD_0), I : acc(p.indices)};
}

function closestOnTri(p, a, b, c) { // Ericson, returns [point, u, v, w] barycentric weights for a,b,c
    const sub = (x, y) => [x[0] - y[0], x[1] - y[1], x[2] - y[2]],
          dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0)
        return [ 1, 0, 0 ];
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3)
        return [ 0, 1, 0 ];
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) {
        const v = d1 / (d1 - d3);
        return [ 1 - v, v, 0 ];
    }
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6)
        return [ 0, 0, 1 ];
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) {
        const w = d2 / (d2 - d6);
        return [ 1 - w, 0, w ];
    }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
        const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
        return [ 0, 1 - w, w ];
    }
    const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
    return [ 1 - v - w, v, w ];
}

(async () => {
    await MeshoptSimplifier.ready;
    // ---- original
    const ch = readChunks(fs.readFileSync(origF)), objs = [];
    for (let i = 0; i < ch.length; i++)
        if (ch[i].type === 4 && ch[i + 1]?.type === 5 && ch[i + 2]?.type === 6 && ch[i + 3]?.type === 7) {
            objs.push({at : i, o : parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw)});
            i += 3;
        }
    const mainK = +arg('--main', objs.reduce((m, x, k) => x.o.verts.length > objs[m].o.verts.length ? k : m, 0));
    // weight sources: the main object + objects whose dominant bones all occur in the main object (skip pouches/backpack on their own bones)
    const domB = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0];
    const mainBones = new Set(objs[mainK].o.verts.map(v => domB(v.w)));
    const OV = [], OF = [];
    for (const {o} of objs.filter(
             (x, k) => k === mainK || !argv.includes('--srcmain') && x.o.verts.every(v => mainBones.has(domB(v.w))))) {
        const base = OV.length;
        o.verts.forEach(v => OV.push(v));
        o.faces.forEach(f => OF.push(f.map(x => x + base)));
    }
    const olo = [ 1e9, 1e9, 1e9 ], ohi = [ -1e9, -1e9, -1e9 ];
    for (const v of OV)
        for (let k = 0; k < 3; k++) {
            olo[k] = Math.min(olo[k], v.p[k]);
            ohi[k] = Math.max(ohi[k], v.p[k]);
        }
    const vol = (V, F, get) => {
        let s = 0;
        for (const f of F) {
            const [a, b, c] = f.map(get);
            s += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) +
                 a[2] * (b[0] * c[1] - b[1] * c[0]);
        }
        return s;
    };
    const mo = objs[mainK].o, origVol = vol(mo.verts, mo.faces, i => mo.verts[i].p);

    // ---- new mesh: simplify
    const g = loadGlb(inp);
    console.log(`GLB: ${g.P.length / 3} wierzch., ${g.I.length / 3} tr.`);
    let [idx, err] = MeshoptSimplifier.simplify(g.I, g.P, 3, TRIS * 3, 0.05, []);
    if (idx.length > TRIS * 3 * 1.3) {
        console.log(`uproszczenie z zachowaniem szwow UV: ${idx.length / 3} tr., dociskam`);
        [idx, err] = MeshoptSimplifier.simplify(g.I, g.P, 3, TRIS * 3, 0.2, []);
    }
    const remap = new Map(), NV = [], NF = [];
    for (let i = 0; i < idx.length; i += 3) {
        const t = [ idx[i], idx[i + 1], idx[i + 2] ].map(x => {
            if (!remap.has(x)) {
                remap.set(x, NV.length);
                NV.push({src : x});
            }
            return remap.get(x);
        });
        NF.push(t);
    }
    console.log(`po uproszczeniu: ${NV.length} wierzch., ${NF.length} tr. (blad ${err.toFixed(4)})`);
    if (NV.length > 65535)
        throw new Error('za duzo wierzcholkow');

    // ---- align: uniform scale by height, feet on the ground, x/z centre of bbox
    const nlo = [ 1e9, 1e9, 1e9 ], nhi = [ -1e9, -1e9, -1e9 ];
    for (const v of NV)
        for (let k = 0; k < 3; k++) {
            const x = g.P[v.src * 3 + k];
            nlo[k] = Math.min(nlo[k], x);
            nhi[k] = Math.max(nhi[k], x);
        }
    const s = (ohi[1] - olo[1]) / (nhi[1] - nlo[1]);
    const off = [
        (olo[0] + ohi[0]) / 2 - (nlo[0] + nhi[0]) / 2 * s, olo[1] - nlo[1] * s,
        (olo[2] + ohi[2]) / 2 - (nlo[2] + nhi[2]) / 2 * s
    ];
    for (const v of NV) {
        v.p = [ 0, 1, 2 ].map(k => g.P[v.src * 3 + k] * s + off[k]);
        v.uv = [ g.T[v.src * 2], g.T[v.src * 2 + 1] ];
    }
    console.log(`skala ${s.toFixed(3)}, oryginal ${olo.map(x => x.toFixed(1))}..${ohi.map(x => x.toFixed(1))}`);
    // ---- fit: try 4 rotations about Y, then ICP (rotation about Y + uniform scale + translation), both directions
    {
        const OTRI = [];
        for (const {o} of objs)
            for (const f of o.faces)
                OTRI.push(f.map(i => o.verts[i].p));
        const near = p => {
            let best = 1e18, bq = null;
            for (const [a, b, c] of OTRI) {
                const w = closestOnTri(p, a, b, c), q = [ 0, 1, 2 ].map(k => a[k] * w[0] + b[k] * w[1] + c[k] * w[2]);
                const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
                if (d < best) {
                    best = d;
                    bq = q;
                }
            }
            return [ bq, best ];
        };
        const step = Math.max(1, Math.floor(NV.length / 1500)), S = [];
        for (let i = 0; i < NV.length; i += step)
            S.push(i);
        const OP = [];
        for (const {o} of objs)
            for (const v of o.verts)
                OP.push(v.p);
        const apply = (P, th, sc, t) =>
            P.map(p => [sc * (p[0] * Math.cos(th) + p[2] * Math.sin(th)) + t[0], sc * p[1] + t[1],
                      sc * (-p[0] * Math.sin(th) + p[2] * Math.cos(th)) + t[2]]);
        if (argv.includes('--mirror')) {
            NV.forEach(v => { v.p[0] = -v.p[0]; });
            console.log('odbicie lustrzane X');
        }
        const base = NV.map(v => v.p.slice()),
              bc = [ 0, 1, 2 ].map(k => base.reduce((t, p) => t + p[k], 0) / base.length),
              oc = [ 0, 1, 2 ].map(k => OP.reduce((t, p) => t + p[k], 0) / OP.length);
        const cen = base.map(p => p.map((x, k) => x - bc[k]));
        const ext = P => {
            const lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ];
            for (const p of P)
                for (let k = 0; k < 3; k++) {
                    lo[k] = Math.min(lo[k], p[k]);
                    hi[k] = Math.max(hi[k], p[k]);
                }
            return hi.map((h, k) => h - lo[k]);
        };
        const oe = ext(OP), err = P => {
            let e = 0;
            for (const i of S)
                e += Math.sqrt(near(P[i])[1]);
            return e / S.length;
        };
        const icp = (th, sc, t) => {
            for (let it = 0; it < 15; it++) {
                const P = apply(cen, th, sc, t), A = [], B = [];
                for (const i of S) {
                    A.push(cen[i]);
                    B.push(near(P[i])[0]);
                }                                                       // new -> original surface
                const step2 = Math.max(1, Math.floor(OP.length / 800)); // original vertices -> nearest new sample
                for (let j = 0; j < OP.length; j += step2) {
                    let bd = 1e18, bi = 0;
                    for (const i of S) {
                        const d = (P[i][0] - OP[j][0]) ** 2 + (P[i][1] - OP[j][1]) ** 2 + (P[i][2] - OP[j][2]) ** 2;
                        if (d < bd) {
                            bd = d;
                            bi = i;
                        }
                    }
                    A.push(cen[bi]);
                    B.push(OP[j]);
                }
                const ma = [ 0, 1, 2 ].map(k => A.reduce((u, p) => u + p[k], 0) / A.length),
                      mb = [ 0, 1, 2 ].map(k => B.reduce((u, p) => u + p[k], 0) / B.length);
                let a = 0, b = 0, num = 0, den = 0;
                for (let i = 0; i < A.length; i++) {
                    const p = A[i].map((x, k) => x - ma[k]), q = B[i].map((x, k) => x - mb[k]);
                    a += p[0] * q[0] + p[2] * q[2];
                    b += p[2] * q[0] - p[0] * q[2];
                }
                if (!argv.includes('--lockrot'))
                    th = Math.atan2(b, a);
                for (let i = 0; i < A.length; i++) {
                    const p = A[i].map((x, k) => x - ma[k]), q = B[i].map((x, k) => x - mb[k]), rp = [
                        p[0] * Math.cos(th) + p[2] * Math.sin(th), p[1], -p[0] * Math.sin(th) + p[2] * Math.cos(th)
                    ];
                    num += q[0] * rp[0] + q[1] * rp[1] + q[2] * rp[2];
                    den += p[0] * p[0] + p[1] * p[1] + p[2] * p[2];
                }
                sc = num / den;
                const rm = apply([ ma ], th, sc, [ 0, 0, 0 ])[0];
                t = mb.map((x, k) => x - rm[k]);
            }
            return {th, sc, t, e : err(apply(cen, th, sc, t))};
        };
        let best = null;
        const ROT = arg('--rot', null);
        if (argv.includes(
                '--tail')) { // start angle from the direction centroid -> farthest point (tail tip) in the XZ plane
            const far = (P, c) => P.reduce((m, p) => {
                const d = (p[0] - c[0]) ** 2 + (p[2] - c[2]) ** 2;
                return d > m[0] ? [ d, p ] : m;
            }, [ -1, null ])[1];
            const tn = far(cen, [ 0, 0, 0 ]), to = far(OP, oc),
                  th0 = Math.atan2(tn[2], tn[0]) - Math.atan2(to[2] - oc[2], to[0] - oc[0]);
            const ne = ext(apply(cen, th0, 1, [ 0, 0, 0 ])),
                  sc0 = Math.sqrt((oe[0] * oe[0] + oe[2] * oe[2]) / (ne[0] * ne[0] + ne[2] * ne[2]));
            best = icp(th0, sc0, oc.slice());
            console.log(`  start z ogona ${(th0 * 180 / Math.PI).toFixed(1)} st. -> ${
                (best.th * 180 / Math.PI).toFixed(1)} st., blad ${best.e.toFixed(3)}`);
        }
        for (let r = 0; r < 4 && !argv.includes('--tail'); r++) {
            if (ROT !== null && r * 90 !== +ROT)
                continue;
            const th0 = r * Math.PI / 2, ne = ext(apply(cen, th0, 1, [ 0, 0, 0 ])),
                  sc0 = Math.sqrt((oe[0] * oe[0] + oe[2] * oe[2]) / (ne[0] * ne[0] + ne[2] * ne[2]));
            const res = icp(th0, sc0, oc.slice());
            console.log(
                `  start ${r * 90} st. -> ${(res.th * 180 / Math.PI).toFixed(1)} st., blad ${res.e.toFixed(3)}`);
            if (!best || res.e < best.e)
                best = res;
        }
        const {th, sc, t} = best;
        const P = argv.includes('--asis') ? NV.map(v => [0, 1, 2].map(k => g.P[v.src * 3 + k])) : apply(cen, th, sc, t);
        NV.forEach((v, i) => { v.p = P[i]; }); // --asis: already in game units (glb_pose.js), keep the position
        console.log(`dopasowanie ICP: obrot ${(th * 180 / Math.PI).toFixed(1)} st., blad ${err(P).toFixed(3)}`);
    }
    if (argv.includes('--fity')) {
        let l = 1e9, h = -1e9, ol = 1e9, oh = -1e9;
        for (const v of NV) {
            l = Math.min(l, v.p[1]);
            h = Math.max(h, v.p[1]);
        }
        for (const v of OV) {
            ol = Math.min(ol, v.p[1]);
            oh = Math.max(oh, v.p[1]);
        }
        const k = (oh - ol) / (h - l);
        for (const v of NV)
            v.p[1] = ol + (v.p[1] - l) * k;
        console.log('--fity: Y x' + k.toFixed(3) + ' przed wagami');
    }
    if (Math.sign(vol(NV, NF, i => NV[i].p)) !== Math.sign(origVol)) {
        NF.forEach(f => f.reverse());
        console.log('odwrocono kolejnosc wierzcholkow trojkatow');
    }

    // ---- weights from closest original surface point
    const mix = (ws, cs) => {
        const m = new Map();
        ws.forEach((w, k) => {
            for (const [b, x] of w)
                m.set(b, (m.get(b) || 0) + x * cs[k]);
        });
        let a = [...m.entries() ].filter(e => e[1] > 0.5).sort((x, y) => y[1] - x[1]).slice(0, 4);
        const sum = a.reduce((t, e) => t + e[1], 0);
        return a.map(([ b, x ]) => [b, x * 100 / sum]);
    };
    const TRI = OF.map(f => f.map(i => OV[i].p));
    const NC = argv.includes('--normcheck'),
          cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
          sub = (a, b) => a.map((x, k) => x - b[k]), nrm = a => {
              const l = Math.hypot(...a) || 1;
              return a.map(x => x / l);
          };
    const TN = TRI.map(([ a, b, c ]) => nrm(cr(sub(b, a), sub(c, a)))), VN = NV.map(() => [0, 0, 0]);
    for (const f of NF) {
        const n = cr(sub(NV[f[1]].p, NV[f[0]].p), sub(NV[f[2]].p, NV[f[0]].p));
        for (const i of f)
            for (let k = 0; k < 3; k++)
                VN[i][k] += n[k];
    }
    const osgn = Math.sign(origVol) * Math.sign(vol(NV, NF, i => NV[i].p)) || 1;
    NV.forEach((v, vi) => {
        const vn = nrm(VN[vi]).map(x => x * osgn);
        let best = 1e18, bw = null;
        for (let pass = 0; pass < 2 && !bw; pass++)
            for (let t = 0; t < OF.length; t++) {
                if (NC && pass === 0 && TN[t][0] * vn[0] + TN[t][1] * vn[1] + TN[t][2] * vn[2] < 0.2)
                    continue;
                const [a, b, c] = TRI[t], w = closestOnTri(v.p, a, b, c),
                             q = [ 0, 1, 2 ].map(k => a[k] * w[0] + b[k] * w[1] + c[k] * w[2]);
                const d = (q[0] - v.p[0]) ** 2 + (q[1] - v.p[1]) ** 2 + (q[2] - v.p[2]) ** 2;
                if (d < best) {
                    best = d;
                    bw = [ t, w ];
                }
            }
        v.w = mix(OF[bw[0]].map(i => OV[i].w), bw[1]);
        v.dist = Math.sqrt(best);
    });
    // smooth weights over the new surface (vertices welded by position, so UV seams don't split the smoothing)
    const SM = +arg('--wsmooth', 6);
    if (SM) {
        const key = p => p.map(x => Math.round(x * 200)).join(','), wid = new Map(), vw = NV.map(v => {
            const k = key(v.p);
            if (!wid.has(k))
                wid.set(k, wid.size);
            return wid.get(k);
        });
        const W = Array.from({length : wid.size}, () => new Map()), cnt = new Array(wid.size).fill(0);
        NV.forEach((v, i) => {
            const m = W[vw[i]];
            cnt[vw[i]]++;
            for (const [b, x] of v.w)
                m.set(b, (m.get(b) || 0) + x);
        });
        W.forEach((m, i) => {
            for (const [b, x] of m)
                m.set(b, x / cnt[i]);
        });
        const nb = Array.from({length : wid.size}, () => new Set());
        for (const f of NF)
            for (let k = 0; k < 3; k++) {
                const a = vw[f[k]], b = vw[f[(k + 1) % 3]];
                if (a !== b) {
                    nb[a].add(b);
                    nb[b].add(a);
                }
            }
        let cur = W;
        for (let it = 0; it < SM; it++)
            cur = cur.map((m, i) => {
                const r = new Map();
                for (const [b, x] of m)
                    r.set(b, x * 0.5);
                const n = nb[i].size || 1;
                for (const j of nb[i])
                    for (const [b, x] of cur[j])
                        r.set(b, (r.get(b) || 0) + x * 0.5 / n);
                if (!nb[i].size)
                    for (const [b, x] of m)
                        r.set(b, x);
                return r;
            });
        NV.forEach((v, i) => {
            let a = [...cur[vw[i]].entries() ].filter(e => e[1] > 2).sort((x, y) => y[1] - x[1]).slice(0, 4);
            const sum = a.reduce((t, e) => t + e[1], 0);
            v.w = a.map(([ b, x ]) => [b, x * 100 / sum]);
        });
        console.log(`wygladzono wagi: ${SM} przebiegow`);
    }
    const ds = NV.map(v => v.dist).sort((a, b) => a - b);
    console.log(`odleglosc do oryginalu: mediana ${ds[ds.length >> 1].toFixed(2)}, 95% ${
        ds[Math.floor(ds.length * 0.95)].toFixed(
            2)}, max ${ds.at(-1).toFixed(2)} (wysokosc ${(ohi[1] - olo[1]).toFixed(1)})`);

    // ---- write
    const newObj = {verts : NV.map(v => ({p : v.p, uv : v.uv, w : v.w})), faces : NF};
    const centre = [ (olo[0] + ohi[0]) / 2, (olo[1] + ohi[1]) / 2, (olo[2] + ohi[2]) / 2 ];
    const res = [];
    let k = 0;
    for (let i = 0; i < ch.length; i++) {
        const hit = objs.find(x => x.at === i);
        if (!hit) {
            res.push(ch[i].raw);
            continue;
        }
        let o = hit.o;
        if (k === mainK)
            o = newObj;
        else
            o = {verts : o.verts.map(v => ({p : centre.slice(), uv : v.uv, w : v.w})), faces : o.faces};
        const w = writeObject(o);
        res.push(w[4], w[5], w[6], w[7]);
        i += 3;
        k++;
    }
    fs.writeFileSync(out, Buffer.concat(res));
    // previews
    let sObj = '';
    for (const v of NV)
        sObj += `v ${v.p.join(' ')}\n`;
    for (const v of NV)
        sObj += `vt ${v.uv[0]} ${1 - v.uv[1]}\n`;
    for (const f of NF)
        sObj += 'f ' + f.map(i => `${i + 1}/${i + 1}`).join(' ') + '\n';
    fs.writeFileSync(out + '.after.obj', sObj);
    // bone check: uv = palette cell per dominant bone (render with a palette texture)
    const bones = [...new Set(NV.map(v => v.w[0][0])) ].sort((a, b) => a - b);
    let sB = '';
    for (const v of NV)
        sB += `v ${v.p.join(' ')}\n`;
    for (const v of NV) {
        const bi = v.w[0][0];
        sB += `vt ${((bi * 7) % 16 + 0.5) / 16} ${1 - (((bi * 7) >> 4) % 16 + 0.5) / 16}\n`;
    }
    for (const f of NF)
        sB += 'f ' + f.map(i => `${i + 1}/${i + 1}`).join(' ') + '\n';
    fs.writeFileSync(out + '.bones.obj', sB);
    console.log(`zapisano ${out}: obiekt ${mainK} = nowy model, pozostale ${objs.length - 1} schowane; kosci: ${
        bones.join(',')}`);
})();
