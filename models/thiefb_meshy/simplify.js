// node simplify.js posed.glb out.glb HEAD HAND REST : triangle budgets for the head, for each hand and for the rest; the parts are simplified separately and share an untouched border, so the skin stays closed; where a longer edge would cut into a foreign uv island the seam keeps its source vertices
const fs = require('fs'), {MeshoptSimplifier : MS} = require('../../tools/node_modules/meshoptimizer');
const [inp, out, ...budget] = process.argv.slice(2), [ head, hand, rest ] = budget.map(Number);
const b = fs.readFileSync(inp), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)), B0 = 28 + jl;
const view = i =>
    b.subarray(B0 + j.bufferViews[i].byteOffset, B0 + j.bufferViews[i].byteOffset + j.bufferViews[i].byteLength);
const P = new Float32Array(Uint8Array.from(view(0)).buffer), I = new Uint32Array(Uint8Array.from(view(2)).buffer);
// head = above the collar, hands = below the cuffs and away from the legs
const UV = new Float32Array(Uint8Array.from(view(1)).buffer), N = 2048, at = new Float32Array(N * N * 3).fill(1e6);
const p3 = i => P.subarray(i * 3, i * 3 + 3), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const texels = (t, f) => {
    const [a, b, c] = Array.from(t, i => [UV[i * 2] * N - .5, UV[i * 2 + 1] * N - .5]),
                 D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (!D)
        return;
    const lo = [ 0, 1 ].map(k => Math.max(0, Math.floor(Math.min(a[k], b[k], c[k])))),
          hi = [ 0, 1 ].map(k => Math.min(N - 1, Math.ceil(Math.max(a[k], b[k], c[k]))));
    for (let y = lo[1]; y <= hi[1]; y++)
        for (let x = lo[0]; x <= hi[0]; x++) {
            const p = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / D,
                  q = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D, r = 1 - p - q;
            if (p >= 0 && q >= 0 && r >= 0)
                f((y * N + x) * 3,
                    [ 0, 1, 2 ].map(k => p * P[t[0] * 3 + k] + q * P[t[1] * 3 + k] + r * P[t[2] * 3 + k]));
        }
};
for (let i = 0; i < I.length; i += 3)
    texels(I.subarray(i, i + 3), (k, p) => at.set(p, k));
// places where a triangle shows texels of another part of the body
const foreign = F => {
    const r = [];
    for (let i = 0; i < F.length; i += 3) {
        const t = F.subarray(i, i + 3);
        const q = [];
        texels(t, (k, p) => at[k] < 1e5 && dist(at.subarray(k, k + 3), p) > .45 && q.push(p));
        if (q.length)
            r.push(q);
    }
    return r;
};
const part = t => {
    const c = [ 0, 1, 2 ].map(k => (P[t[0] * 3 + k] + P[t[1] * 3 + k] + P[t[2] * 3 + k]) / 3);
    if (c[1] > 22.9 && Math.abs(c[0]) < 2)
        return 0;
    return c[1] < 14.2 && c[1] > 10 && Math.abs(c[0]) > 4.05 ? c[0] < 0 ? 1 : 2 : 3;
};
(async () => {
    await MS.ready;
    MS.useExperimentalFeatures = true;
    const [first] = MS.simplify(I, P, 3, 60000 * 3, .02, []), G = [ [], [], [], [] ];
    for (let i = 0; i < first.length; i += 3) {
        const t = first.subarray(i, i + 3);
        G[part(t)].push(...t);
    }
    const lock = new Uint8Array(P.length / 3), key = i => p3(i).join(), twins = new Map();
    first.forEach(i => twins.set(key(i), (twins.get(key(i)) || new Set()).add(i)));
    const seam = [...twins.values() ].filter(q => q.size > 1).map(q => [...q]);
    let F;
    for (let round = 0; round < 12; round++) {
        F = Uint32Array.from(G.flatMap((g, k) => {
            const [r, e] = MS.simplifyWithAttributes(Uint32Array.from(g), P, 3, UV, 2, [ 0, 0 ], lock,
                [ head, hand, hand, rest ][k] * 3, .2, [ 'LockBorder' ]);
            console.log([ 'head', 'hand', 'hand', 'rest' ][k], g.length / 3, '->', r.length / 3, 'error', e.toFixed(4));
            return Array.from(r);
        }));
        const bad = foreign(F);
        let n = 0;
        for (const q of seam)
            if (!lock[q[0]] && bad.some(t => t.some(p => dist(p3(q[0]), p) < .22)))
                q.forEach(i => lock[i] = 1), n++;
        console.log('round', round, 'foreign', bad.length, 'locked', n);
        if (!n)
            break;
    }
    const parts = [ 0, 1 ].map(view).concat(Buffer.from(F.buffer), view(3)), bin = [];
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
    console.log('triangles', F.length / 3);
})();
