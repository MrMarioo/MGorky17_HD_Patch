// node simplify.js posed.glb out.glb TRIANGLES : the head and the hands are enlarged only while the error is measured, so they keep more triangles; where a longer edge would show a foreign uv island the seam keeps its source vertices
const fs = require('fs'), {MeshoptSimplifier : MS} = require('../../tools/node_modules/meshoptimizer');
const [inp, out, count] = process.argv.slice(2);
const b = fs.readFileSync(inp), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)), B0 = 28 + jl;
const view = i =>
    b.subarray(B0 + j.bufferViews[i].byteOffset, B0 + j.bufferViews[i].byteOffset + j.bufferViews[i].byteLength);
const P = new Float32Array(Uint8Array.from(view(0)).buffer), UV = new Float32Array(Uint8Array.from(view(1)).buffer),
      I = new Uint32Array(Uint8Array.from(view(2)).buffer), N = 2048;
const W = JSON.parse(fs.readFileSync(inp + '.w.json', 'utf8')),
      SEG = JSON.parse(fs.readFileSync(process.argv[5], 'utf8')).segs;
const SCALE = {
    glowa : 1.9,
    'dlon P' : 2,
    'palce P' : 2,
    'dlon L' : 2,
    'palce L' : 2,
    'stopa P' : 1.1,
    'stopa L' : 1.1
};
const root = SEG.map(s => SEG.find(q => q.name === s.name.replace('palce', 'dlon')).to[0]);
const p3 = i => P.subarray(i * 3, i * 3 + 3), dist = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
const Q = Float32Array.from(P);
for (let i = 0; i < P.length / 3; i++) {
    const l = W[UV[i * 2].toFixed(5) + ',' + UV[i * 2 + 1].toFixed(5)], t = l.reduce((s, x) => s + x[1], 0);
    for (const [k, w] of l)
        for (let c = 0; c < 3; c++)
            Q[i * 3 + c] += w / t * ((SCALE[SEG[k].name] || 1) - 1) * (P[i * 3 + c] - root[k][c]);
}
const at = new Float32Array(N * N * 3).fill(1e6);
const texels = (t, f, e = 0) => {
    const [a, d, c] = Array.from(t, i => [UV[i * 2] * N - .5, UV[i * 2 + 1] * N - .5]),
                 D = (d[1] - c[1]) * (a[0] - c[0]) + (c[0] - d[0]) * (a[1] - c[1]);
    if (!D)
        return;
    const lo = [ 0, 1 ].map(k => Math.max(0, Math.floor(Math.min(a[k], d[k], c[k])))),
          hi = [ 0, 1 ].map(k => Math.min(N - 1, Math.ceil(Math.max(a[k], d[k], c[k]))));
    for (let y = lo[1]; y <= hi[1]; y++)
        for (let x = lo[0]; x <= hi[0]; x++) {
            const p = ((d[1] - c[1]) * (x - c[0]) + (c[0] - d[0]) * (y - c[1])) / D,
                  q = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D, r = 1 - p - q;
            if (p >= -e && q >= -e && r >= -e)
                f((y * N + x) * 3,
                    [ 0, 1, 2 ].map(k => p * P[t[0] * 3 + k] + q * P[t[1] * 3 + k] + r * P[t[2] * 3 + k]));
        }
};
for (let i = 0; i < I.length; i += 3)
    texels(I.subarray(i, i + 3), (k, p) => at.set(p, k));
const FAR = +(process.env.FAR || .25);
const foreign = F => {
    const r = [];
    for (let i = 0; i < F.length; i += 3) {
        const q = [];
        texels(F.subarray(i, i + 3), (k, p) => at[k] < 1e5 && dist(at.subarray(k, k + 3), p) > FAR && q.push(p), .03);
        if (q.length)
            r.push(q);
    }
    return r;
};
(async () => {
    await MS.ready;
    MS.useExperimentalFeatures = true;
    const lock = new Uint8Array(P.length / 3), twins = new Map(), key = i => p3(i).join();
    for (const i of new Set(I)) {
        const k = key(i);
        twins.has(k) ? twins.get(k).push(i) : twins.set(k, [ i ]);
    }
    const seam = [...twins.values() ].filter(q => q.length > 1);
    let F;
    for (let round = 0; round < 10; round++) {
        const [r, e] = MS.simplifyWithAttributes(I, Q, 3, UV, 2, [ 0, 0 ], lock, count * 3, .2, []);
        F = r;
        const bad = foreign(F);
        let n = 0;
        for (const q of seam)
            if (!lock[q[0]] && bad.some(t => t.some(p => dist(p3(q[0]), p) < .12))) {
                q.forEach(i => lock[i] = 1);
                n++;
            }
        console.log('runda', round, 'tr', F.length / 3, 'blad', e.toFixed(4), 'obce', bad.length, 'zablokowane', n);
        if (!n)
            break;
    }
    const parts = [ view(0), view(1), Buffer.from(F.buffer, F.byteOffset, F.byteLength), view(3) ], bin = [];
    let o = 0;
    parts.forEach((q, k) => {
        const pad = Buffer.alloc((4 - q.length % 4) % 4);
        j.bufferViews[k] = {buffer : 0, byteOffset : o, byteLength : q.length};
        bin.push(q, pad);
        o += q.length + pad.length;
    });
    j.buffers[0].byteLength = o;
    j.accessors[2].count = F.length;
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
    fs.writeFileSync(out, Buffer.concat([ h, js, h2, ...bin ]));
})();
