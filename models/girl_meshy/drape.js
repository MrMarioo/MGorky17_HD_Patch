// widens the skirt just enough that no leg comes through it in any animation; the push is outward from the middle, smooth around the skirt and along its height
const A = require('../../tools/anim_lib.js'), {sub, add, times, dot, cross, clamp, ramp} = require('./common.js');
const B = A.bfr('../_test_anim/pliki/girl.bfr'), CENTRE = [ -16.7, 9, -9.4 ], TOP = 9, LOW = -.6, NA = 90, NT = 24;
const FRAMES = [];
for (let k = 1; k < B.n; k += k < 31 ? 1 : 7)
    FRAMES.push(k);
const skin = (v, k) => {
    const q = [ 0, 0, 0 ];
    for (const [b, w] of v.w) {
        const m = B.mat(k, b);
        for (let i = 0; i < 3; i++)
            q[i] += (m[i] * v.p[0] + m[3 + i] * v.p[1] + m[6 + i] * v.p[2] + m[9 + i]) * w / 100;
    }
    return q;
};
const cell = p => [(Math.atan2(p[0] - CENTRE[0], p[2] - CENTRE[2]) / 2 / Math.PI + .5) * NA,
    clamp((TOP - p[1]) / (TOP - LOW), 0, 1) * NT];

// distance of the outermost triangle along a horizontal ray, and the place it has in the resting skirt
const hit = (from, way, list, P, rest) => {
    let best = -1, spot = null;
    for (const t of list) {
        const a = P[t[0]], e = sub(P[t[1]], a), f = sub(P[t[2]], a), h = cross(way, f), d = dot(e, h);
        if (Math.abs(d) < 1e-9)
            continue;
        const s = sub(from, a), u = dot(s, h) / d;
        if (u < 0 || u > 1)
            continue;
        const q = cross(s, e), v = dot(way, q) / d;
        if (v < 0 || u + v > 1)
            continue;
        const r = dot(f, q) / d;
        if (r > best) {
            best = r;
            spot = [ 0, 1, 2 ].map(i => rest[t[0]].p[i] * (1 - u - v) + rest[t[1]].p[i] * u + rest[t[2]].p[i] * v);
        }
    }
    return [ best, spot ];
};

module.exports = (verts, faces, part, old, margin = .12, rounds = 3) => {
    const skirt = faces.filter(t => t.every(i => !part[i] && verts[i].p[1] < TOP + .5)), legs = [];
    faces.forEach(t => {
        if (Math.abs(part[t[0]]) !== 1)
            return;
        const p = t.map(i => verts[i]);
        for (const c of [[ 1, 0, 0 ], [ .5, .5, 0 ], [ .34, .33, .33 ]])
            legs.push({p, c});
    });
    const push = new Float64Array(NA * (NT + 1)), start = verts.map(v => v.p);
    const field = p => {
        const [a, t] = cell(p), i = Math.floor(a), j = Math.min(NT - 1, Math.floor(t)), f = a - i, g = t - j,
                  at = (x, y) => push[((x + NA) % NA) * (NT + 1) + y];
        return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
    };
    const node = (x, j) => (x + NA) % NA * (NT + 1) + j;
    const outline = (list, P, all) => push.map((_, e) => {
        const turn = (Math.floor(e / (NT + 1)) / NA - .5) * 2 * Math.PI, way = [ Math.sin(turn), 0, Math.cos(turn) ];
        return hit([ CENTRE[0], TOP - e % (NT + 1) / NT * (TOP - LOW), CENTRE[2] ], way, list, P, all)[0];
    });
    const soften = g => g.map((_, e) => {
        const x = Math.floor(e / (NT + 1)), t = e % (NT + 1);
        let sum = 0, w = 0;
        for (let i = -1; i <= 1; i++)
            for (let j = -1; j <= 1; j++)
                if (t + j >= 0 && t + j <= NT) {
                    const k = (i ? 1 : 2) * (j ? 1 : 2);
                    sum += g[node(x + i, t + j)] * k;
                    w += k;
                }
        return sum / w * ramp(t / 5);
    });
    const apply = () => verts.forEach((v, i) => {
        if (part[i] || start[i][1] > TOP)
            return;
        const d = [ start[i][0] - CENTRE[0], 0, start[i][2] - CENTRE[2] ], r = Math.hypot(d[0], d[2]) || 1;
        v.p = add(start[i], times(d, field(start[i]) / r * ramp(r / 2)));
    });
    // hollows of the new skirt are first filled up to the outline of the original one
    const model = old.verts.map(v => v.p),
          cloth = v => v.w.reduce((s, [ b, w ]) => s + (b > 5 && b < 18 ? w : 0), 0) > 98,
          aim = outline(old.faces.filter(t => t.every(i => cloth(old.verts[i]))), model, old.verts),
          now = outline(skirt, start, verts);
    let hollow = push.map((_, e) => {
        let j = e % (NT + 1), x = Math.floor(e / (NT + 1));
        while (j && (aim[node(x, j)] < 0 || now[node(x, j)] < 0))
            j--;
        return clamp(aim[node(x, j)] - now[node(x, j)] + .2, 0, 1.8);
    });
    for (let k = 0; k < 3; k++)
        hollow = soften(hollow);
    hollow.forEach((x, e) => push[e] = x);
    apply();
    console.log('hollows filled by at most', Math.max(...push).toFixed(2));
    for (let round = 0; round < rounds; round++) {
        const still = verts.map(v => v.p);
        const need = new Float64Array(push.length);
        let worst = 0, many = 0;
        for (const k of FRAMES) {
            const P = verts.map((v, i) => !part[i] && v.p[1] < TOP + 1 ? skin(v, k) : null),
                  top = skin({p : CENTRE, w : [ [ 17, 100 ] ]}, k),
                  low = skirt.reduce(
                      (s, t) => {
                          if (verts[t[0]].p[1] < .5) {
                              s[3]++;
                              for (let i = 0; i < 3; i++)
                                  s[i] += P[t[0]][i];
                          }
                          return s;
                      },
                      [ 0, 0, 0, 0 ]),
                  down = [ 0, 1, 2 ].map(i => low[i] / low[3] - top[i]), bins = Array.from({length : 72}, () => []);
            const axis = y => add(top, times(down, clamp((y - top[1]) / down[1], 0, 1.2)));
            for (const t of skirt) {
                const l = t.map(i => {
                    const m = axis(P[i][1]);
                    return Math.floor((Math.atan2(P[i][0] - m[0], P[i][2] - m[2]) / 2 / Math.PI + .5) * 72);
                });
                let a = Math.min(...l), b = Math.max(...l);
                if (b - a > 36)
                    [a, b] = [ b, a + 72 ];
                for (let i = a - 1; i <= b + 1; i++)
                    bins[(i + 72) % 72].push(t);
            }
            for (const {p, c} of legs) {
                const q = p.map(v => skin(v, k)).reduce((s, x, i) => add(s, times(x, c[i])), [ 0, 0, 0 ]);
                if (q[1] > top[1] - 1)
                    continue;
                const m = axis(q[1]), d = [ q[0] - m[0], 0, q[2] - m[2] ], r = Math.hypot(d[0], d[2]);
                if (r < .5)
                    continue;
                const bin = Math.floor((Math.atan2(d[0], d[2]) / 2 / Math.PI + .5) * 72) % 72,
                      [ far, place ] = hit(m, times(d, 1 / r), bins[bin], P, verts);
                if (!place || far >= r + margin)
                    continue;
                const lack = r + margin - far, [ a, t ] = cell(place),
                      e = Math.round(a) % NA * (NT + 1) + Math.round(t);
                if (lack > 2.5)
                    continue;
                need[e] = Math.max(need[e], Math.min(lack, .45));
                worst = Math.max(worst, lack - margin);
                if (lack > margin)
                    many++;
            }
        }
        console.log('drape round', round, 'deepest', worst.toFixed(2), 'points through', many);
        // outer radius of the resting skirt, and the radius asked for around every lack
        const more = new Float64Array(push.length), reach = outline(skirt, still, verts);
        need.forEach((n, e) => {
            if (!n || reach[e] < 0)
                return;
            const x = Math.floor(e / (NT + 1)), t = e % (NT + 1);
            for (let i = -14; i <= 14; i++)
                for (let j = 0; j <= NT; j++) {
                    const o = node(x + i, j), far = Math.hypot(i / 9, j < t ? (t - j) / 12 : 0);
                    if (reach[o] > 0)
                        more[o] = Math.max(more[o], Math.min(n, reach[e] + n - reach[o] - far * far * 1.6));
                }
        });
        soften(more).forEach((x, e) => push[e] += x);
        apply();
    }
    console.log('skirt widened by at most', Math.max(...push).toFixed(2));
};
