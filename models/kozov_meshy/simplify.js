// node simplify.js in.obj texture.png body.glb parts.json HEAD HAND REST BAG POUCH : triangle budgets; head, hands and rest of the body share an untouched border, so the skin stays closed
const fs = require('fs'), {MeshoptSimplifier : MS} = require('../../tools/node_modules/meshoptimizer'),
      {readObj, weld, flatten} = require('./mesh.js'), {readPng} = require('../../tools/pngread.js');
const [inp, texF, glb, partsF, ...budget] = process.argv.slice(2),
                               [ HEAD, HAND, REST, BAG, POUCH ] = budget.map(Number);
const N = 2048, m = weld(readObj(inp)), tex = readPng(texF), CH = tex.ch || 3;

// Where a longer edge would show a foreign uv island of another colour, the seam gets back its source vertex nearest to the spot; repeated until clean.
function reduce(name, own, cap, regions, regionOf) {
    const {P, T, I} = flatten(m, own.concat(cap)), capped = new Set(I.subarray(own.length * 3)),
                 at = new Float32Array(N * N * 3).fill(1e6);
    const p3 = i => P.subarray(i * 3, i * 3 + 3), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    // Walks the texels of one triangle: stores their 3D position (check = false) or collects the spots with a foreign colour.
    const walk = (i0, i1, i2, check) => {
        const ax = T[i0 * 2] * N - .5, ay = T[i0 * 2 + 1] * N - .5, bx = T[i1 * 2] * N - .5,
              by = T[i1 * 2 + 1] * N - .5, cx = T[i2 * 2] * N - .5, cy = T[i2 * 2 + 1] * N - .5,
              D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
        if (!D)
            return null;
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(N - 1, Math.ceil(Math.max(ax, bx, cx))),
              y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(N - 1, Math.ceil(Math.max(ay, by, cy)));
        const spots = [];
        let R = 0, G = 0, B = 0, own = 0;
        for (let y = y0; y <= y1; y++)
            for (let x = x0; x <= x1; x++) {
                const p = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / D,
                      q = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / D, r = 1 - p - q;
                if (p < 0 || q < 0 || r < 0)
                    continue;
                const k = (y * N + x) * 3, X = p * P[i0 * 3] + q * P[i1 * 3] + r * P[i2 * 3],
                      Y = p * P[i0 * 3 + 1] + q * P[i1 * 3 + 1] + r * P[i2 * 3 + 1],
                      Z = p * P[i0 * 3 + 2] + q * P[i1 * 3 + 2] + r * P[i2 * 3 + 2];
                if (!check) {
                    at[k] = X;
                    at[k + 1] = Y;
                    at[k + 2] = Z;
                    continue;
                }
                const dx = at[k] - X, dy = at[k + 1] - Y, dz = at[k + 2] - Z, c = (y * N + x) * CH;
                if (at[k] < 1e5 && dx * dx + dy * dy + dz * dz > .16)
                    spots.push(X, Y, Z, tex.px[c], tex.px[c + 1], tex.px[c + 2]);
                else {
                    R += tex.px[c];
                    G += tex.px[c + 1];
                    B += tex.px[c + 2];
                    own++;
                }
            }
        if (!check)
            return null;
        const odd = [ 0, 0, 0 ];
        let n = 0;
        for (let i = 0; i < spots.length; i += 6)
            if (!own ||
                Math.abs(spots[i + 3] - R / own) + Math.abs(spots[i + 4] - G / own) + Math.abs(spots[i + 5] - B / own) >
                    90) {
                odd[0] += spots[i];
                odd[1] += spots[i + 1];
                odd[2] += spots[i + 2];
                n++;
            }
        return n > 0 ? odd.map(x => x / n) : null;
    };
    for (let i = 0; i < own.length * 3; i += 3)
        walk(I[i], I[i + 1], I[i + 2], false);
    const foreign = F => {
        const r = [];
        for (let i = 0; i < F.length; i += 3) {
            if (capped.has(F[i]) && capped.has(F[i + 1]) && capped.has(F[i + 2]))
                continue;
            const spot = walk(F[i], F[i + 1], F[i + 2], true);
            if (spot)
                r.push(spot);
        }
        return r;
    };
    const lock = new Uint8Array(P.length / 3), key = i => p3(i).join(), twins = new Map();
    const [first] = MS.simplify(I, P, 3, Math.min(I.length, regions.reduce((x, y) => x + y) * 3 * 4), .02, []);
    const G = regions.map(() => []);
    for (let i = 0; i < first.length; i += 3) {
        const t = first.subarray(i, i + 3);
        G[regionOf([ 0, 1, 2 ].map(k => (p3(t[0])[k] + p3(t[1])[k] + p3(t[2])[k]) / 3))].push(...t);
    }
    first.forEach(i => twins.set(key(i), (twins.get(key(i)) || new Set()).add(i)));
    const seam = [...twins.values() ].filter(q => q.size > 1).map(q => [...q]);
    let F, bad;
    for (let round = 0; round < 14; round++) {
        const done = G.map((g, k) => MS.simplifyWithAttributes(Uint32Array.from(g), P, 3, T, 2, [ 1, 1 ], lock,
                               Math.min(g.length, regions[k] * 3), .2, [ 'LockBorder' ])[0]),
              count = done.map(f => f.length / 3);
        F = Uint32Array.from(done.flatMap(f => Array.from(f)));
        bad = foreign(F);
        let n = 0;
        for (const c of bad) {
            let best = .8, at;
            for (const q of seam) {
                const d = dist(p3(q[0]), c);
                if (d < best && !lock[q[0]]) {
                    best = d;
                    at = q;
                }
            }
            if (at) {
                at.forEach(i => lock[i] = 1);
                n++;
            }
        }
        if (!n)
            break;
    }
    console.log(
        name, I.length / 3, '->', first.length / 3, '->', F.length / 3, 'trojkatow, obca faktura w', bad.length);
    const id = new Map(), V = [], uv = [], out = [];
    F.forEach(i => {
        if (!id.has(i)) {
            id.set(i, V.length);
            V.push(Array.from(p3(i)));
            uv.push([ T[i * 2], T[i * 2 + 1] ]);
        }
        out.push(id.get(i));
    });
    return {V, uv, F : out};
}

function writeGlb(f, {V, uv, F}) {
    const bin = [ Float32Array.from(V.flat()), Float32Array.from(uv.flat()), Uint32Array.from(F) ].map(
        a => Buffer.from(a.buffer));
    let o = 0;
    const j = {
        asset : {version : '2.0'},
        buffers : [ {byteLength : bin.reduce((t, b) => t + b.length, 0)} ],
        bufferViews : bin.map(b => {
            const v = {buffer : 0, byteOffset : o, byteLength : b.length};
            o += b.length;
            return v;
        }),
        accessors : [
            {bufferView : 0, componentType : 5126, count : V.length, type : 'VEC3'},
            {bufferView : 1, componentType : 5126, count : V.length, type : 'VEC2'},
            {bufferView : 2, componentType : 5125, count : F.length, type : 'SCALAR'}
        ],
        meshes : [ {primitives : [ {attributes : {POSITION : 0, TEXCOORD_0 : 1}, indices : 2} ]} ]
    };
    let js = Buffer.from(JSON.stringify(j));
    js = Buffer.concat([ js, Buffer.alloc((4 - js.length % 4) % 4, 32) ]);
    const h = Buffer.alloc(20), h2 = Buffer.alloc(8);
    h.write('glTF', 0, 'latin1');
    h.writeUInt32LE(2, 4);
    h.writeUInt32LE(28 + js.length + o, 8);
    h.writeUInt32LE(js.length, 12);
    h.write('JSON', 16, 'latin1');
    h2.writeUInt32LE(o, 0);
    h2.write('BIN\0', 4, 'latin1');
    fs.writeFileSync(f, Buffer.concat([ h, js, h2, ...bin ]));
}

(async () => {
    await MS.ready;
    MS.useExperimentalFeatures = true;
    const body = reduce('cialo', m.parts.body, m.parts.body_cap, [ HEAD, HAND, HAND, REST ],
        c => c[1] > 22.6 && Math.abs(c[0]) < 2.2  ? 0
             : c[1] > 18 && Math.abs(c[0]) > 11.4 ? c[0] < 0 ? 1 : 2
                                                  : 3);
    writeGlb(glb, body);
    const parts = {};
    for (const n of ['pouchR', 'pouchL', 'bagTop', 'bagLow'])
        parts[n] = reduce(n, m.parts[n], m.parts[n + '_cap'], [ n.startsWith('bag') ? BAG : POUCH ], () => 0);
    fs.writeFileSync(partsF, JSON.stringify(parts));
    console.log('trojkaty ciala', body.F.length / 3);
})();
