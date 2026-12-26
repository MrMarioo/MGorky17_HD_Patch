// node layout.js in.glb out.glb hands.json : Meshy file in game units, legs, arms and hands moved onto the original skeleton, fingers half closed (in the game bones 21 and 26 bend them only at the knuckles)
const fs = require('fs');
const [inp, out, handsF] = process.argv.slice(2), b = Buffer.from(fs.readFileSync(inp)), jl = b.readUInt32LE(12),
                 j = JSON.parse(b.toString('utf8', 20, 20 + jl)), pr = j.meshes[0].primitives[0];
const at = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView];
    return {
        o : 28 + jl + (v.byteOffset || 0) + (a.byteOffset || 0),
        st : v.byteStride || {VEC2 : 8, VEC3 : 12}[a.type],
        n : a.count
    };
};
const pos = at(pr.attributes.POSITION), P = [];
for (let i = 0; i < pos.n; i++)
    P.push([ 0, 1, 2 ].map(k => b.readFloatLE(pos.o + i * pos.st + k * 4)));
let lo = 1e9, hi = -1e9;
for (const p of P) {
    lo = Math.min(lo, p[1]);
    hi = Math.max(hi, p[1]);
}
const SC = 27.1 / (hi - lo), sm = (x, a, c) => {
    const t = Math.min(1, Math.max(0, (x - a) / (c - a)));
    return t * t * (3 - 2 * t);
};
const Q = P.map(p => {
    let [x, y, z] = [ p[0] * SC, (p[1] - lo) * SC, p[2] * SC - .5 ];
    const s = Math.sign(x), ax = Math.abs(x);
    if (ax < 5 && y < 14) {
        const low = 1 - sm(y, 3, 12), foot = 1 - sm(y, 2.6, 4.5);
        x -= s * .3 * low;
        z += .35 * (1 - sm(y, 3, 8));
        z = z + (-.75 + (z + .75) * .9 - z) * foot;
    }
    if (y > 17) {
        const arm = sm(ax, 4, 7), hand = sm(ax, 10.9, 11.7);
        y += -.13 * arm * (1 - hand) + hand * (.17 + .05 * (ax - 11.7));
        z += .25 * arm * (1 - hand);
    }
    return [ x, y, z ];
});

// hands.json: uv -> [distance along the arm before bending, 1 = thumb], used by weights.js
const TH = -.565;
const flat = Q.map(p => Math.abs(p[0]) > 10 && p[1] > 18
                            ? [ +Math.abs(p[0]).toFixed(3), p[2] > TH && Math.abs(p[0]) < 13.45 ? 1 : 0 ]
                            : null);
const tx = at(pr.attributes.TEXCOORD_0), hands = {};
// Fingers: four pieces beyond KN on each side, the thumb stays in front of them (z > TH).
const KN = 13.15, BEND = [ [ 0, 8 ], [ .43, 72 ], [ .75, 40 ] ], ARC = .4, CUTS = [ -9, -1.92, -1.49, -1.02 ],
      rad = Math.PI / 180;
for (const s of [1, -1]) {
    const tips = Q.filter(p => p[0] * s > 13.95 && p[1] > 18);
    const F = CUTS.map((c, i) => tips.filter(p => p[2] > c && p[2] < (CUTS[i + 1] ?? 9))).map(L => ({
        z : L.reduce((t, p) => t + p[2], 0) / L.length,
        tip : L.reduce((m, p) => Math.max(m, p[0] * s), 0)
    }));
    console.log('strona', s, 'palce', F.map(f => f.z.toFixed(2) + ' czubek ' + f.tip.toFixed(2)).join(' | '));
    if (process.env.NOBEND)
        continue;
    const idx = Q.map((_, i) => i).filter(i => Q[i][0] * s > KN - ARC && Q[i][1] > 18);
    const fng = i => F.reduce((m, f) => Q[i][2] > CUTS[F.indexOf(f)] ? f : m, F[0]);
    const mid = new Map(F.map(f => [f, []]));
    for (const i of idx)
        if (Q[i][2] < TH && Q[i][0] * s > KN)
            mid.get(fng(i)).push(Q[i]);
    for (const f of F) {
        const L = mid.get(f), n = 24, len = f.tip - KN, cy = [];
        for (let k = 0; k <= n; k++) {
            const x = KN + len * k / n, q = L.filter(p => Math.abs(p[0] * s - x) < .08).map(p => p[1]);
            cy.push(
                q.length ? (q.reduce((a, c) => Math.min(a, c)) + q.reduce((a, c) => Math.max(a, c))) / 2 : cy.at(-1));
        }
        f.cy = x => {
            const t = Math.min(n - 1e-6, Math.max(0, (x - KN) / len * n)), k = Math.floor(t);
            return cy[k] + (cy[k + 1] - cy[k]) * (t - k);
        };
        // centre line after bending, sampled every STEP
        const STEP = .01, A0 = KN - ARC, line = [ [ A0, f.cy(KN), 0 ] ];
        for (let x = A0; x < f.tip + .3; x += STEP) {
            const [px, py] = line.at(-1),
                       g = BEND.reduce(
                           (t, [ u, d ]) => t + d * rad * sm(x, KN + u * len - ARC / 2, KN + u * len + ARC / 2), 0);
            line.push([ px + Math.cos(g) * STEP, py - Math.sin(g) * STEP, g ]);
        }
        f.at = x => line[Math.min(line.length - 1, Math.max(0, Math.round((x - A0) / STEP)))];
    }
    // between neighbouring fingers the bend is blended up to WEB, so that the skin joining them does not tear
    const WEB = KN + .45;
    for (const i of idx) {
        const p = Q[i], x = p[0] * s, thumb = p[2] > TH && x < 13.45 ? 1 : 0;
        if (thumb)
            continue;
        const n = F.indexOf(fng(i)), w = .2 * (1 - sm(x, WEB - .2, WEB)), R = [];
        for (const m of [n - 1, n, n + 1]) {
            if (!F[m] || m !== n && w < 1e-3)
                continue;
            const lo = m ? CUTS[m] : -99, hi = CUTS[m + 1] ?? 99, d = Math.min(p[2] - lo, hi - p[2]),
                  t = w < 1e-3 ? 1 : Math.min(1, Math.max(0, d / (2 * w) + .5));
            const [cx, cy, g] = F[m].at(x), h = p[1] - F[m].cy(x);
            R.push([ t, cx + Math.sin(g) * h, cy + Math.cos(g) * h ]);
        }
        const sum = R.reduce((t, q) => t + q[0], 0);
        p[0] = s * R.reduce((t, q) => t + q[0] * q[1], 0) / sum;
        p[1] = R.reduce((t, q) => t + q[0] * q[2], 0) / sum;
    }
}
for (let i = 0; i < Q.length; i++)
    if (flat[i])
        hands[[ 0, 1 ].map(k => b.readFloatLE(tx.o + i * tx.st + k * 4)).join()] = flat[i];
fs.writeFileSync(handsF, JSON.stringify(hands));
Q.forEach((p, i) => p.forEach((x, k) => b.writeFloatLE(x, pos.o + i * pos.st + k * 4)));
fs.writeFileSync(out, b);
console.log('skala', SC.toFixed(3), 'punktow', Q.length);
