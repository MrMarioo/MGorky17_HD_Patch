// Painted layout of the side walls in world units (x front to back, y up): yellow stripe with the triangle, letters cut from the Meshy name plate, hand, scratches
const {clamp, mix, step, noise, fbm, random, polygon} = require('./lib.js'), {SIDE, inView, HW} = require('./uklad.js');
const PLATE = {
    x0 : 200,
    y0 : 212,
    x1 : 530,
    y1 : 312
},
      CAP = 3, PITCH = [ -5.72, -1.87, 1.95, 5.71 ];

const glyphs = m => {
    const [x0, y0] = inView(PLATE.x0, PLATE.y0).map(Math.round),
               [ x1, y1 ] = inView(PLATE.x1, PLATE.y1).map(Math.round), w = x1 - x0, h = y1 - y0,
               v = new Float32Array(w * h), id = new Int32Array(w * h).fill(-1), parts = [];
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const k = ((y + y0) * m.w + x + x0) * 3;
            v[y * w + x] = step(40, 110, m.rgb[k] - m.rgb[k + 2]);
        }
    for (let i = 0; i < w * h; i++) {
        if (v[i] < .5 || id[i] >= 0)
            continue;
        const p = {n : 0, x0 : w, x1 : 0, y0 : h, y1 : 0}, st = [ i ], q = parts.length;
        id[i] = q;
        while (st.length) {
            const k = st.pop(), x = k % w, y = k / w | 0;
            p.n++;
            p.x0 = Math.min(p.x0, x);
            p.x1 = Math.max(p.x1, x);
            p.y0 = Math.min(p.y0, y);
            p.y1 = Math.max(p.y1, y);
            for (const e of [x ? k - 1 : k, x < w - 1 ? k + 1 : k, k - w, k + w])
                if (e >= 0 && e < w * h && id[e] < 0 && v[e] >= .5) {
                    id[e] = q;
                    st.push(e);
                }
        }
        parts.push({...p, q});
    }
    const big = parts.filter(p => p.n > 1500).sort((a, b) => a.x0 - b.x0);
    if (big.length !== 4)
        throw Error('tabliczka: znaleziono liter ' + big.length);
    const scale = CAP / (big[0].y1 - big[0].y0 + 1), foot = big[0].y1 + 1;
    return big.map(p => {
        const own = new Float32Array(w * h);
        for (let y = 2; y < h - 2; y++)
            for (let x = 2; x < w - 2; x++) {
                let near = false;
                for (let b = -2; b <= 2 && !near; b++)
                    for (let a = -2; a <= 2; a++)
                        near = near || id[(y + b) * w + x + a] === p.q;
                own[y * w + x] = near ? v[y * w + x] : 0;
            }
        const mid = (p.x0 + p.x1 + 1) / 2;
        // u along the line of text from the middle of the letter, t up from its foot
        return (u, t) => {
            const x = mid + u / scale - .5, y = foot - t / scale - .5, a = Math.floor(x), b = Math.floor(y);
            if (a < 0 || b < 0 || a >= w - 1 || b >= h - 1)
                return 0;
            const k = b * w + a;
            return mix(mix(own[k], own[k + 1], x - a), mix(own[k + w], own[k + w + 1], x - a), y - b);
        };
    });
};

// hand with the thumb up, traced from the original; a point repeated is a sharp corner
const HAND = [
    [
        [ 578, 150 ], [ 578, 150 ], [ 570, 122 ], [ 559, 98 ], [ 562, 75 ], [ 576, 62 ], [ 588, 68 ], [ 591, 90 ],
        [ 605, 111 ], [ 627, 135 ], [ 645, 156 ], [ 645, 156 ], [ 681, 162 ], [ 681, 162 ], [ 680, 195 ], [ 672, 226 ],
        [ 672, 226 ], [ 650, 230 ], [ 632, 242 ], [ 613, 255 ], [ 613, 255 ], [ 588, 257 ], [ 565, 254 ], [ 551, 244 ],
        [ 550, 233 ], [ 550, 233 ], [ 538, 226 ], [ 536, 213 ], [ 536, 213 ], [ 528, 205 ], [ 528, 192 ], [ 528, 192 ],
        [ 523, 180 ], [ 527, 163 ], [ 541, 155 ], [ 560, 152 ], [ 578, 150 ], [ 578, 150 ]
    ],
    [ [ 528, 192 ], [ 558, 193 ], [ 588, 189 ], [ 597, 179 ], [ 588, 169 ], [ 565, 168 ], [ 545, 171 ] ],
    [ [ 536, 213 ], [ 566, 214 ], [ 595, 209 ], [ 604, 199 ], [ 596, 189 ] ],
    [ [ 550, 233 ], [ 574, 234 ], [ 601, 228 ], [ 609, 218 ], [ 602, 208 ] ],
    [ [ 611, 254 ], [ 604, 247 ], [ 613, 238 ], [ 607, 228 ] ]
];
const PLACE = {
    x : .88,
    y : 26.44,
    size : .022,
    turn : -36 * Math.PI / 180,
    thin : .8
},
      STROKE = .2;
const curve = P => {
    const r = [];
    for (let i = 0; i < P.length - 1; i++) {
        const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
        if (b[0] === c[0] && b[1] === c[1])
            continue;
        for (let k = 0; k < 6; k++) {
            const t = k / 6;
            r.push(
                [ 0, 1 ].map(g => .5 * (2 * b[g] + (c[g] - a[g]) * t + (2 * a[g] - 5 * b[g] + 4 * c[g] - d[g]) * t * t +
                                           (3 * b[g] - a[g] - 3 * c[g] + d[g]) * t * t * t)));
        }
    }
    return [...r, P[P.length - 1] ];
};
const handLines = (p = PLACE) => HAND.map(l => curve(l).map(([ x, y ]) => {
    const a = (x - 602) * p.size * p.thin, b = (158 - y) * p.size;
    return [ p.x + a * Math.cos(p.turn) - b * Math.sin(p.turn), p.y + a * Math.sin(p.turn) + b * Math.cos(p.turn) ];
}));
const toLines = L => {
    const seg = L.flatMap(l => l.slice(1).map((q, i) => [...l[i], ...q])), xs = seg.flatMap(s => [s[0], s[2]]),
          ys = seg.flatMap(s => [s[1], s[3]]),
          box = [ Math.min(...xs) - .5, Math.max(...xs) + .5, Math.min(...ys) - .5, Math.max(...ys) + .5 ];
    return (x, y) => {
        if (x < box[0] || x > box[1] || y < box[2] || y > box[3])
            return 9;
        let d = 9;
        for (const [ax, ay, bx, by] of seg) {
            const ex = bx - ax, ey = by - ay, k = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1));
            d = Math.min(d, Math.hypot(x - ax - ex * k, y - ay - ey * k));
        }
        return d;
    };
};

const SCRATCH = {};
const scratches = (x, y, name, on = [ 158, 152, 148 ]) => {
    if (!SCRATCH[name]) {
        const r = random(name === 'right' ? 501 : name === 'left' ? 733 : 947);
        SCRATCH[name] = Array.from({length : 15}, () => {
            const a = r() < .7 ? .5 + r() * .5 : r() * 3.1, l = 1.2 + 4.5 * r() ** 2, x = (r() - .5) * 17,
                  y = -1 + 28 * r();
            return {x, y, c : Math.cos(a), s : Math.sin(a), l, w : .01 + .02 * r(), k : .4 + .5 * r(), n : r() * 99};
        });
    }
    const out = [];
    for (const s of SCRATCH[name]) {
        const u = (x - s.x) * s.c + (y - s.y) * s.s, v = (y - s.y) * s.c - (x - s.x) * s.s;
        if (u < 0 || u > s.l || Math.abs(v) > .4)
            continue;
        const e = Math.abs(v - .3 * (fbm(u * 1.1, s.n, 5) - .5)), k = s.k * step(s.w + .035, s.w * .4, e) *
                                                                      step(0, .5, Math.min(u, s.l - u)) *
                                                                      step(.2, .5, noise(u * 3.5, s.n, 6));
        if (k > .02)
            out.push({color : on, k});
    }
    return out;
};

module.exports = (slope, name, seed) => {
    const G = glyphs(slope), right = name === 'right', shape = polygon(SIDE.stripe), hand = toLines(handLines()),
          {cx, cy, angle} = SIDE.text, c = Math.cos(angle), s = Math.sin(angle), edge = SIDE.triangle;
    const letters = (x, y) => {
        // seen from outside the front is on the left of the right wall and on the right of the left one; the text always reads from left to right
        const a = (right ? 1 : -1) * (x - cx), b = y - cy, u = right ? a * c + b * s : a * c - b * s,
              t = (right ? b * c - a * s : b * c + a * s) + CAP / 2;
        let m = 0;
        if (t > -.4 && t < CAP + .4 && Math.abs(u) < 8)
            G.forEach((g, i) => m = Math.max(m, g(u - PITCH[i], t)));
        return m;
    };
    return {
        paint : (x, y) => {
            const wx = x + .09 * (fbm(x * 3, y * 3, seed + 1) - .5), wy = y + .09 * (fbm(x * 3, y * 3, seed + 2) - .5),
                  d = shape(wx, wy), letter = letters(x, y),
                  near = step(.6, 0, -d) * (d < 0 ? 1 : 0) - .6 * letter -
                         step(4, 1.6, Math.hypot(x - PLACE.x, y - PLACE.y));
            const chips = .5 * fbm(x * .8, y * .8, seed + 3) + .28 * fbm(x * 3.4, y * 3.4, seed + 4) +
                          .22 * fbm(x * 9, y * 9, seed + 10) + .055 * near;
            const whole = 1 - .94 * step(.61, .63, chips), k = Math.max(step(.03, -.03, d), letter) * whole;
            const zone = y > 15 ? step(15, 27, y) : step(6.5, 3.5, y) * .9,
                  cream = letter > .05 ? 0 : clamp(zone + 1.5 * (fbm(x * .45, y * .45, seed + 5) - .56));
            // dark outline of the letters and the shadow of the triangle over the navy field
            const t = (edge.y + edge.k * (x - edge.x) - y) / Math.hypot(1, edge.k), low = step(.1, .5, x - edge.x),
                  shadow =
                      d < 0 || t < 0 || y < 14.9 ? 0 : .8 * low * step(1.25 + .8 * (noise(x, y, seed + 6) - .5), .1, t),
                  halo = Math.max(...[[ .06, .06 ], [ -.06, .06 ], [ .06, -.06 ], [ -.06, -.06 ]].map(
                      ([ p, q ]) => letters(x + p, y + q)));
            return {
                k,
                cream,
                shade : mix(.72, 1, letter > .05 ? step(.3, .95, letter) : step(0, .12, -d)),
                dark : Math.max(shadow, 0.5 * halo * (1 - letter))
            };
        },
        lines : (x, y, painted) => {
            const r = scratches(x, y, name, painted > .4 ? [ 58, 52, 58 ] : undefined), h = hand(x, y);
            if (h < .3)
                r.push({
                    color : [ 17, 16, 24 ],
                    k : .95 * step(STROKE / 2 + .03, STROKE / 2 - .03, h + .03 * (noise(x * 7, y * 7, seed + 7) - .5)) *
                            (1 - .7 * step(.6, .68, fbm(x * 3, y * 3, seed + 8)))
                });
            return r;
        }
    };
};
module.exports.scratches = scratches;
module.exports.handLines = handLines;
