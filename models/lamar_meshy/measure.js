// node measure.js new.msh : hands, feet, height and coat skirt of the new model against the original in the game animations, bones, weights and welded points
const A = require('../../tools/anim_lib.js'), W0 = require('./attach.js'),
      {sub, add, times, dot, cross, len} = require('./common.js');
const file = process.argv[2], ORIG = '../orig_all/lamar.msh';
const B = A.bfr('../_test_anim/pliki/lamar.bfr'), OO = A.load(ORIG), NN = A.load(file), O = OO[2], N = NN[2];
const CLIPS = {
    knee4 : [ 52, 105 ],
    knee_idle : [ 106, 185 ],
    crouch : [ 436, 498 ],
    death : [ 499, 561 ],
    def_loop : [ 562, 682 ],
    grenade : [ 951, 1002 ],
    deathB : [ 1170, 1244 ],
    pistol : [ 1380, 1437 ],
    walk : [ 1438, 1467 ],
    salut : [ 1681, 1730 ]
};
const HANDS = {
    left : [ 20, 21, 22 ],
    right : [ 26, 27, 28 ]
};
const fix = x => x.toFixed(2), main = v => v.w.reduce((a, b) => b[1] > a[1] ? b : a)[0],
      rest = o => o.verts.map(v => v.p), pose = (o, k) => k ? A.poseG(o, B, k) : rest(o);
const low = V => V.reduce((m, p) => Math.min(m, p[1]), 1e9);
const has = (v, b) => v.w.reduce((s, [ c, w ]) => c === b ? s + w : s, 0);

// ---- hands: middle of the surface below the wrist, the axis from the wrist to it and the row of the knuckles (widest direction of the fingers across that axis)
const faces = (o, bones) => o.faces.filter(f => f.every(i => bones.includes(main(o.verts[i]))));
const pieces = (V, F) => F.map(f => {
    const p = f.map(i => V[i]);
    return [ times(add(add(p[0], p[1]), p[2]), 1 / 3), len(cross(sub(p[1], p[0]), sub(p[2], p[0]))) / 2 ];
});
const centre = l =>
    times(l.reduce((s, [ m, a ]) => add(s, times(m, a)), [ 0, 0, 0 ]), 1 / l.reduce((s, x) => s + x[1], 0));
const frame = (V, F, fingers, wrist) => {
    const c = centre(pieces(V, F)), axis = times(sub(c, wrist), 1 / len(sub(c, wrist))), l = pieces(V, fingers),
          f = centre(l);
    let n = [ .3, .2, .9 ];
    for (let r = 0; r < 200; r++) {
        let s = [ 0, 0, 0 ];
        l.forEach(([ m, a ]) => {
            const d = sub(m, f), e = sub(d, times(axis, dot(d, axis)));
            s = add(s, times(e, dot(e, n) * a));
        });
        n = times(s, 1 / len(s));
    }
    return {c, n, axis};
};
const angle = (a, b, both) => Math.acos(Math.min(1, both ? Math.abs(dot(a, b)) : dot(a, b))) * 57.2958;
const WRIST = {
    left : [ 3.99, 5.27, -1.6, 20 ],
    right : [ -3.7, 5.36, -1.17, 26 ]
};
const moved = (p, bone, k) => {
    if (!k)
        return p;
    const m = B.mat(k, bone);
    return [ 0, 1, 2 ].map(i => m[i] * p[0] + m[3 + i] * p[1] + m[6 + i] * p[2] + m[9 + i]);
};
const near = (p, V, F) => F.reduce((m, f) => {
    for (const w of [[ 1, 0, 0 ], [ 0, 1, 0 ], [ 0, 0, 1 ], [ .5, .5, 0 ], [ 0, .5, .5 ], [ .5, 0, .5 ],
             [ 1 / 3, 1 / 3, 1 / 3 ]])
        m = Math.min(m, len(sub(p, w.reduce((s, x, i) => add(s, times(V[f[i]], x)), [ 0, 0, 0 ]))));
    return m;
}, 1e9);
const grip = W0.points(ORIG).one_hand;
for (const [name, k] of [[ 'rest', 0 ], [ 'pistol', 1410 ], [ 'grenade', 978 ]]) {
    const a = pose(O, k), b = pose(N, k), out = [];
    for (const [side, bones] of Object.entries(HANDS)) {
        const [x, y, z, bone] = WRIST[side], w = moved([ x, y, z ], bone, k), fa = faces(O, bones),
                        fb = faces(N, bones), p = frame(a, fa, faces(O, bones.slice(1)), w),
                        q = frame(b, fb, faces(N, bones.slice(1)), w);
        out.push(side + ' centre ' + fix(len(sub(p.c, q.c))) + ' (' + sub(q.c, p.c).map(fix).join(' ') +
                 ') long axis ' + angle(p.axis, q.axis).toFixed(0) + ' deg, knuckle row ' +
                 angle(p.n, q.n, 1).toFixed(0) + ' deg');
        if (side === 'right') {
            const g = moved(grip.at, grip.bone, k);
            out.push('grip point to the hand ' + fix(near(g, a, fa)) + ' / ' + fix(near(g, b, fb)));
        }
    }
    console.log('hands', name.padEnd(8), out.join(' | '));
}

// ---- height and feet
const every = (l, k) => l.flatMap(o => pose(o, k)), top = V => V.reduce((m, p) => Math.max(m, p[1]), -1e9);
console.log('rest height original', fix(low(every(OO, 0))), fix(top(every(OO, 0))), '| new', fix(low(every(NN, 0))),
    fix(top(every(NN, 0))));
const pick = (o, bones) => o.verts.map((_, i) => i).filter(i => bones.includes(main(o.verts[i])));
// toe cap and heel of every boot: middle of the lowest vertices at either end of the sole
const SOLES = [ O, N ].map(o => [1, -1].map(side => {
    const l = o.verts.map((_, i) => i).filter(i => o.verts[i].p[1] < -9.3 && o.verts[i].p[0] * side > 0),
          z = l.map(i => o.verts[i].p[2]), front = Math.max(...z), back = Math.min(...z);
    return [ l.filter(i => o.verts[i].p[2] > front - .35), l.filter(i => o.verts[i].p[2] < back + .35) ];
}));
const middle = (V, l) => {
    const r = [ 0, 1, 2 ].map(k => l.map(i => V[i][k]));
    return r.map(c => (Math.min(...c) + Math.max(...c)) / 2);
};
// ---- skirt: longest stretch of its edges, growth of the web between the thighs, depth of a flap inside the other leg
const isCoat = o => o.verts.map(v => v.p[1] > -1.2 && v.p[1] < 2.6 && Math.hypot(v.p[0], v.p[2] + 1.6) > 2.3 &&
                                     has(v, 2) + has(v, 7) + has(v, 3) + has(v, 8) > 20);
const skirt = [ O, N ].map(o => {
    const coat = isCoat(o), edges = new Set(), P = rest(o);
    o.faces.forEach(f => f.forEach((i, k) => {
        const j = f[(k + 1) % 3];
        if (coat[i] && coat[j] && len(sub(P[i], P[j])) > .05)
            edges.add(Math.min(i, j) + ',' + Math.max(i, j));
    }));
    const web = o.faces.filter(f => f.some(i => has(o.verts[i], 2) > 5) && f.some(i => has(o.verts[i], 7) > 5) &&
                                    f.some(i => o.verts[i].p[1] > -3));
    return {
        coat,
        edges : [...edges ].map(e => e.split(',').map(Number)),
        web,
        P,
        flaps : o.verts.map((_, i) => i).filter(i => coat[i])
    };
});
const area = (V, F) => F.reduce((s, f) => s + len(cross(sub(V[f[1]], V[f[0]]), sub(V[f[2]], V[f[0]]))) / 2, 0);
const LEGS =
    [ [ 2, [ 2.05, 4.3, -1.76 ], [ 1.56, -1.32, -.55 ] ], [ 7, [ -2.05, 4.3, -1.76 ], [ -1.3, -1.49, -1.53 ] ] ];
const inLeg = (o, V, s, k) => s.flaps.reduce((worst, i) => {
    LEGS.forEach(([ bone, hip, knee ], n) => {
        if (has(o.verts[i], LEGS[1 - n][0]) < 60)
            return;
        const a = moved(hip, bone, k), b = moved(knee, bone, k), u = sub(b, a), t = dot(sub(V[i], a), u) / dot(u, u);
        if (t > .55 && t < 1)
            worst = Math.max(worst, 1.3 - len(sub(V[i], add(a, times(u, t)))));
    });
    return worst;
}, 0);
for (const [name, [ from, to ]] of Object.entries(CLIPS)) {
    const foot = [ 0, 0 ], hand = {left : 0, right : 0}, stretch = [ 0, 0 ], web = [ 0, 0 ], deep = [ 0, 0 ];
    let sole = 0, under = [ 1e9 ];
    for (let k = from; k <= to; k += 2) {
        const V = [ pose(O, k), pose(N, k) ], d = low(V[1]) - low(V[0]);
        if (Math.abs(d) > Math.abs(sole))
            sole = d;
        NN.forEach((o, n) => {
            const P = n === 2 ? V[1] : pose(o, k);
            P.forEach((p, i) => {
                if (p[1] < under[0])
                    under = [ p[1], main(o.verts[i]), k ];
            });
        });
        SOLES[0].forEach((ends, s) => ends.forEach((l, e) => foot[s] = Math.max(foot[s],
                                                       len(sub(middle(V[0], l), middle(V[1], SOLES[1][s][e]))))));
        for (const side of ['left', 'right']) {
            hand[side] =
                Math.max(hand[side], len(sub(middle(V[0], pick(O, HANDS[side])), middle(V[1], pick(N, HANDS[side])))));
        }
        [O, N].forEach((o, n) => {
            const s = skirt[n];
            for (const [i, j] of s.edges)
                stretch[n] = Math.max(stretch[n], len(sub(V[n][i], V[n][j])) - len(sub(s.P[i], s.P[j])));
            web[n] = Math.max(web[n], area(V[n], s.web) / area(s.P, s.web));
            deep[n] = Math.max(deep[n], inLeg(o, V[n], s, k));
        });
    }
    console.log(name.padEnd(9), 'lowest point', fix(sole), '(' + fix(under[0] + 9.88), 'from the ground, bone',
        under[1] + ', frame', under[2] + ')', '| toes and heels', foot.map(fix).join(' '), '| hands', fix(hand.left),
        fix(hand.right), '| skirt edges +' + stretch.map(fix).join(' / +'), '| web x' + web.map(fix).join(' / x'),
        '| flap in the other leg', deep.map(fix).join(' / '));
}

// ---- file: the game welds vertices at one place on load, so their weights have to agree
NN.forEach((o, n) => {
    const spots = new Map();
    let clash = 0;
    o.verts.forEach(v => {
        const k = v.p.join(), w = v.w.map(x => x.join(':')).sort().join();
        if (spots.has(k) && spots.get(k) !== w)
            clash++;
        spots.set(k, spots.get(k) ?? w);
    });
    const used = [...new Set(o.verts.flatMap(v => v.w.map(w => w[0]))) ].sort((a, b) => a - b);
    console.log('object', n, 'triangles', OO[n].faces.length, '->', o.faces.length, '| influences',
        o.verts.reduce((s, v) => s + v.w.length, 0), '| bad sums',
        o.verts.filter(v => Math.abs(v.w.reduce((s, w) => s + w[1], 0) - 100) > .01).length,
        '| one place, different weights', clash, '| bones', used.join(' '));
});
// ---- open edges, counted by position: a closed object has none
[OO, NN].forEach((l, n) => console.log(n ? 'new' : 'original', 'open edges',
                     l.map(o => {
                          const at = new Map(),
                                id = o.verts.map(v => at.get(v.p.join()) ?? at.set(v.p.join(), at.size).size - 1),
                                E = new Map();
                          o.faces.forEach(f => f.forEach((i, k) => {
                              const a = id[i], b = id[f[(k + 1) % 3]], e = Math.min(a, b) + ',' + Math.max(a, b);
                              if (a !== b)
                                  E.set(e, (E.get(e) ?? 0) + 1);
                          }));
                          return [...E.values() ].filter(c => c === 1).length;
                      }).join(' ')));
const bones = l => new Set(l.flatMap(o => o.verts.flatMap(v => v.w.map(w => w[0])))), n = bones(NN);
console.log('bones missing:', [...bones(OO) ].filter(b => !n.has(b)).join(' ') || 'none');
