// node layout.js in.glb original.msh out.glb : Meshy soldier in the T pose, moved limb by limb onto the original mesh, hands fitted to the original hands, fingers half closed
const fs = require('fs'), A = require('../../tools/anim_lib.js');
const [inp, origF, out] = process.argv.slice(2), b = Buffer.from(fs.readFileSync(inp)), jl = b.readUInt32LE(12);
const j = JSON.parse(b.toString('utf8', 20, 20 + jl)), acc = j.accessors[j.meshes[0].primitives[0].attributes.POSITION],
      view = j.bufferViews[acc.bufferView], off = 28 + jl + (view.byteOffset || 0) + (acc.byteOffset || 0),
      st = view.byteStride || 12;
const sm = (x, a, c) => {
    const t = Math.min(1, Math.max(0, (x - a) / (c - a)));
    return t * t * (3 - 2 * t);
};
const span = L => {
    let lo = 1e9, hi = -1e9;
    for (const x of L) {
        lo = Math.min(lo, x);
        hi = Math.max(hi, x);
    }
    return [ lo, hi ];
};

// O = dense samples of the original surface, P = the new model scaled to its height
const om = A.load(origF).sort((a, c) => c.verts.length - a.verts.length)[0], O = [];
for (const f of om.faces) {
    const [p, q, r] = f.map(i => om.verts[i].p), n = 24;
    for (let u = 0; u <= n; u++)
        for (let v = 0; v <= n - u; v++)
            O.push(p.map((x, k) => (x * u + q[k] * v + r[k] * (n - u - v)) / n));
}
const raw = Array.from({length : acc.count}, (_, i) => [0, 1, 2].map(k => b.readFloatLE(off + i * st + k * 4)));
const [lo, hi] = span(raw.map(p => p[1])), [ olo, ohi ] = span(om.verts.map(v => v.p[1])), SC = (ohi - olo) / (hi - lo);
const P = raw.map(p => [p[0] * SC, (p[1] - lo) * SC + olo, p[2] * SC]);

// sections: extent of axis k in slices along axis a, smoothed table of (original - new) as a function of the position
const HALF = .12, STEP = .1;
const table = (from, to, a, k, pick, value) => {
    const n = Math.round((to - from) / STEP) + 1, side = [ O, P ].map(L => {
        const s = Array.from({length : n}, () => [1e9, -1e9]);
        for (const p of L) {
            if (!pick(p))
                continue;
            const x = a ? p[a] : Math.abs(p[a]), v = k ? p[k] : Math.abs(p[k]);
            for (let i = Math.max(0, Math.ceil((x - HALF - from) / STEP));
                 i <= Math.min(n - 1, Math.floor((x + HALF - from) / STEP)); i++) {
                s[i][0] = Math.min(s[i][0], v);
                s[i][1] = Math.max(s[i][1], v);
            }
        }
        return s;
    });
    const d = side[0].map((o, i) => o[0] > o[1] || side[1][i][0] > side[1][i][1] ? null : value(o, side[1][i])),
          SIG = 6;
    const T = d.map((_, i) => {
        let s = 0, w = 0;
        d.forEach((v, m) => {
            const g = Math.exp(-((m - i) ** 2) / 2 / SIG ** 2);
            if (v !== null && g > 1e-3) {
                s += v * g;
                w += g;
            }
        });
        return s / w;
    });
    return x => {
        const t = Math.min(n - 1.001, Math.max(0, (x - from) / STEP)), i = Math.floor(t);
        return T[i] + (T[i + 1] - T[i]) * (t - i);
    };
};
const mid = (o, n) => (o[0] + o[1] - n[0] - n[1]) / 2;
const body = p => Math.abs(p[0]) < 3.6, arm = p => p[1] > 9.5;

// wrist of the original = first vertices that belong to the hand alone, wrist of the new model = the steepest step behind the cuff
const HAND = [ 20, 25 ], hand = om.verts.filter(v => v.w.some(([ q, w ]) => HAND.includes(q) && w > 99)).map(v => v.p);
const OW = span(hand.map(p => Math.abs(p[0])))[0], [ oz0, oz1 ] = span(hand.map(p => p[2])),
      [ oy0, oy1 ] = span(hand.map(p => p[1]));
const area = x => {
    const q = P.filter(p => Math.abs(Math.abs(p[0]) - x) < .04 && arm(p)), [ y0, y1 ] = span(q.map(p => p[1])),
          [ z0, z1 ] = span(q.map(p => p[2]));
    return (y1 - y0) * (z1 - z0);
};
const cut = Array.from({length : 40}, (_, i) => OW - 1.2 + i * .05), ar = cut.map(area);
const NW = cut[ar.reduce((m, _, i) => i > 2 && ar[i - 2] - ar[i] > ar[m - 2] - ar[m] ? i : m, 3)];
const TIP = span(P.map(p => Math.abs(p[0])))[1];

const dyArm = table(3, NW, 0, 1, arm, mid), dzArm = table(3, NW, 0, 2, arm, mid);
const dzBody = table(olo, ohi, 1, 2, body, mid);
const dxLeg = table(olo, 4, 1, 0, body, (o, n) => Math.max(mid(o, n), .1 - n[0]));
const foot = [ O, P ].map(L => {
    const [a, c] = span(L.filter(p => p[1] < olo + .5).map(p => p[2]));
    return c - a;
});
const FOOT = Math.max(.86, Math.min(1, foot[0] / foot[1])), ankle = olo + 3.3;

const HS = .84, LEN = (TIP - NW) * HS, KN = OW + LEN * .53, BEND = [ [ 0, 46 ], [ .42, 58 ], [ .74, 36 ] ], ARC = .22;
for (const p of P) {
    const s = Math.sign(p[0]), ax = Math.abs(p[0]), [, y, z ] = p;
    const a = sm(ax, 3.1, 5.2) * (y > 8 ? 1 : 0), drop = sm(ax, 1.4, 4.2) * sm(y, 9.5, 12);
    let x = ax;
    if (y < 4)
        x += dxLeg(y) * (1 - sm(y, .5, 3.5));
    p[0] = s * (x + (OW - NW) * sm(ax, 9, NW));
    p[1] = y + dyArm(Math.max(3, ax)) * drop;
    const f = 1 - sm(y, olo + 1.6, ankle), zc = -1.1;
    p[2] = z + dzBody(y) * (1 - a) + dzArm(ax) * a;
    p[2] = zc + (p[2] - zc) * (1 - f * (1 - FOOT));
}
// hands: scaled about the wrist, moved to the middle of the original hand, then the fingers follow a bent centre line
for (const s of [1, -1]) {
    const L = P.filter(p => p[0] * s > OW - .6), palm = L.filter(p => p[0] * s > OW + .4 && p[0] * s < OW + 1.4);
    const [y0, y1] = span(palm.map(p => p[1])), [ z0, z1 ] = span(palm.map(p => p[2])), my = (y0 + y1) / 2,
               mz = (z0 + z1) / 2, dy = (oy0 + oy1) / 2 - my, dz = (oz0 + oz1) / 2 - mz;
    for (const p of L) {
        const w = sm(p[0] * s, OW - .5, OW + .35), k = 1 - w * (1 - HS);
        p[0] = s * (p[0] * s < OW ? p[0] * s : OW + (p[0] * s - OW) * HS);
        p[1] = my + (p[1] - my) * k + dy * w;
        p[2] = mz + (p[2] - mz) * k + dz * w;
    }
    const F = L.filter(p => p[0] * s > KN - ARC), n = 30, tip = OW + LEN, cy = [];
    for (let i = 0; i <= n; i++) {
        const x = KN + (tip - .15 - KN) * i / n, q = F.filter(p => Math.abs(p[0] * s - x) < .05).map(p => p[1]),
              [ u, v ] = span(q);
        cy.push(q.length > 3 ? (u + v) / 2 : cy.at(-1));
    }
    const base = cy[0], mean = x => {
        const t = Math.min(n - 1e-6, Math.max(0, (x - KN) / (tip - .15 - KN) * n)), i = Math.floor(t);
        return cy[i] + (cy[i + 1] - cy[i]) * (t - i);
    };
    const D = .01, line = [ [ KN - ARC, base, 0 ] ];
    for (let x = KN - ARC; x < tip + .3; x += D) {
        const g = BEND.reduce((t, [ u, d ]) => {
            const c = KN + u * (tip - KN);
            return t + d * Math.PI / 180 * sm(x, c - ARC, c + ARC);
        }, 0), [ px, py ] = line.at(-1);
        line.push([ px + Math.cos(g) * D, py - Math.sin(g) * D, g ]);
    }
    for (const p of F) {
        const x = p[0] * s, [ cx, c, g ] = line[Math.min(line.length - 1, Math.round((x - KN + ARC) / D))],
              h = p[1] - mean(x);
        p[0] = s * (cx + Math.sin(g) * h);
        p[1] = c + Math.cos(g) * h;
    }
}
P.forEach((p, i) => p.forEach((x, k) => b.writeFloatLE(x, off + i * st + k * 4)));
fs.writeFileSync(out, b);
const f2 = x => x.toFixed(2);
console.log(
    'skala', f2(SC), 'nadgarstek', f2(NW), '->', f2(OW), 'dlon', f2(TIP - NW), '->', f2(LEN), 'stopa x', f2(FOOT));
console.log('rece dy', [ 4, 6, 8, 10 ].map(x => f2(dyArm(x))).join(' '), 'dz',
    [ 4, 6, 8, 10 ].map(x => f2(dzArm(x))).join(' '), '| tulow dz',
    [ 6, 9, 12, 15, 17 ].map(x => f2(dzBody(x))).join(' '), '| nogi dx',
    [ -8.5, -6, -3, 0 ].map(x => f2(dxLeg(x))).join(' '), 'dz',
    [ -8.5, -6, -3, 0, 3 ].map(x => f2(dzBody(x))).join(' '));
