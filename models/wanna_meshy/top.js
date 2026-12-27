// node top.js picture.png out.png : top of the basin in its real proportions from a picture seen straight from above (rim, liquid, skeleton)
const L = require('./layout.js'),
      {writePng, loadFloat, clamp, smooth, sample, blur, unweave, random} = require('./lib.js');
const [file, out] = process.argv.slice(2), P = loadFloat(file);
if (P.w !== 1896 || P.h !== 1004)
    throw Error('inny obraz: zmierz od nowa RIM, LIQUID i AXIS');
// pixels of the picture: outer edge and width of the rim, liquid without the shadow along the upper wall, axis of the skeleton
const RIM = {
    x : [ 123, 1797 ],
    y : [ 96, 866 ],
    top : [ 97, 153 ],
    bottom : [ 807, 865 ],
    left : [ 124, 179 ],
    right : [ 1741, 1796 ]
};
const LIQUID = {
    x : [ 188, 1732 ],
    y : [ 182, 794 ]
},
      AXIS = 490;
// the skeleton is widened this many times; farther than CALM units from the axis only liquid is left
const WIDEN = 1.2, CALM = [ 5.9, 6.9 ];
const {w, hgt : h} = L.TOP, m = new Float32Array(w * h * 3), rand = random(11);

const noise = (w, h, sigma) => {
    const n = blur(new Float32Array(w * h).map(() => rand() - .5), w, h, 1, sigma);
    const d = Math.sqrt(n.reduce((s, x) => s + x * x, 0) / n.length);
    return {w, h, m : n.map(x => x / d)};
};
const crop = ([ x0, x1 ], [ y0, y1 ]) => {
    const w = x1 - x0, h = y1 - y0, m = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w * 3; x++)
            m[y * w * 3 + x] = P.m[((y0 + y) * P.w + x0) * 3 + x];
    return {w, h, m};
};

// The large tones of the liquid are stretched to the new width, the fine detail is not: near the axis it keeps the scale
// of the skeleton, along the long walls it comes 1:1 from the opposite edge of the picture, turned by 180 degrees.
const liquid = crop(LIQUID.x, LIQUID.y), tone = {
    w : liquid.w,
    h : liquid.h,
    m : blur(liquid.m, liquid.w, liquid.h, 3, 15)
};
const fine = {
    w : liquid.w,
    h : liquid.h,
    m : liquid.m.map((v, i) => v - tone.m[i])
};
const half = [ L.long / 2 - L.LIP, L.short / 2 - L.LIP ], S = liquid.w / 2 / half[0], axis = AXIS - LIQUID.y[0];
const mid = CALM[0] * S / WIDEN;
// row of the picture for a distance from the axis; the slope changes smoothly at CALM[0]
const row = z => {
    const s = Math.sign(z), a = Math.abs(z) * S / WIDEN, room = s < 0 ? axis : liquid.h - axis,
          full = half[1] * S / WIDEN;
    if (a <= mid)
        return axis + s * a;
    const t = (a - mid) / (full - mid), k = (room - mid) / (full - mid);
    return axis + s * (mid + (full - mid) * (t + (k - 1) * t * t * (1.5 - .5 * t)));
};
const wave = noise(w, h, 9), a3 = [ 0, 0, 0 ], b3 = [ 0, 0, 0 ], c3 = [ 0, 0, 0 ];
const liquidAt = (x, z, i) => {
    const X = (x + half[0]) * S, c = sample(tone, X, row(z), c3);
    const a = sample(fine, X, axis + z * S / WIDEN, a3);
    const edge = half[1] - Math.abs(z), b = sample(fine, liquid.w - X, z < 0 ? liquid.h - edge * S : edge * S, b3);
    const k = smooth(Math.abs(z) + .35 * wave.m[i], CALM[0], CALM[1]), n = Math.hypot(k, 1 - k);
    return [ 0, 1, 2 ].map(g => c[g] + (a[g] * (1 - k) + b[g] * k) / n);
};

// Short strips of the rim are longer than in the picture: the middle is filled with the middle of the opposite one, turned.
const FADE = 40, need = Math.round((L.short + 2 * L.RIM_OUT) * (RIM.x[1] - RIM.x[0]) / (L.long + 2 * L.RIM_OUT));
const calm = c => ({w : c.w, h : c.h, m : unweave(c.m, c.w, c.h, 2.6, 16, .3)});
const strips = {
    top : calm(crop(RIM.x, RIM.top)),
    bottom : calm(crop(RIM.x, RIM.bottom))
};
const raw = {
    left : calm(crop(RIM.left, RIM.y)),
    right : calm(crop(RIM.right, RIM.y))
};
for (const [name, other] of [[ 'left', 'right' ], [ 'right', 'left' ]]) {
    const own = raw[name], far = raw[other], w = own.w, H = own.h, cut = H >> 1, m = new Float32Array(w * need * 3);
    const add = need - H, from = (H - add >> 1) - FADE;
    const speck = noise(w, need, 3);
    for (let y = 0; y < need; y++)
        for (let x = 0; x < w; x++) {
            const y0 = cut - FADE / 2 + 8 * speck.m[y * w + x], y1 = need - cut + FADE / 2 + 8 * speck.m[y * w + x];
            const k = smooth(y, y0 - FADE / 2, y0 + FADE / 2) * (1 - smooth(y, y1 - FADE / 2, y1 + FADE / 2));
            const p = Math.min(H - 1, y < need / 2 ? y : y - add), q = clamp(H - 1 - (from + y - cut + FADE), 0, H - 1);
            for (let g = 0; g < 3; g++)
                m[(y * w + x) * 3 + g] = own.m[(p * w + x) * 3 + g] * (1 - k) + far.m[(q * w + w - 1 - x) * 3 + g] * k;
        }
    strips[name] = {w, h : need, m};
}
const wide = L.RIM_OUT + L.RIM_IN, X1 = L.long + 2 * L.RIM_OUT, Z1 = L.short + 2 * L.RIM_OUT;
// Colour of the rim; on the inner wall it is mirrored at the edge. The rounded corners of the picture are filled from
// the inside.
const ROUND = .75, KNOWN = .6;
const rimAt = (x, z) => {
    const cx = clamp(x, ROUND, X1 - ROUND), cz = clamp(z, ROUND, Z1 - ROUND), r = Math.hypot(x - cx, z - cz);
    if (x !== cx && z !== cz && r > KNOWN) {
        x = cx + (x - cx) * (2 * KNOWN / r - 1);
        z = cz + (z - cz) * (2 * KNOWN / r - 1);
    }
    const d = {left : x, right : X1 - x, top : z, bottom : Z1 - z}, e = {}, c = [ 0, 0, 0 ];
    const near = Math.min(d.left, d.right), far = Math.min(d.top, d.bottom);
    const k = clamp((near - far) / .2 + .5, 0, 1);
    const long = d.top < d.bottom ? 'top' : 'bottom', short = d.left < d.right ? 'left' : 'right';
    const a = strips[long], b = strips[short];
    const fold = d => d < wide ? d / wide : .97 - .9 * Math.min(1, (d - wide) / (L.LIP - L.RIM_IN)), u = fold(far),
          v = fold(near);
    sample(a, x / X1 * a.w, (long === 'top' ? u : 1 - u) * a.h, a3);
    sample(b, (short === 'left' ? v : 1 - v) * b.w, z / Z1 * b.h, b3);
    return c.map((_, g) => a3[g] * k + b3[g] * (1 - k));
};

const drip = noise(w, h, 5);
for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
        const X = L.toWorld(L.span.x, x + .5), Z = L.toWorld(L.span.z, y + .5), i = y * w + x;
        const inside = Math.min(X, X1 - X, Z, Z1 - Z) - wide, deep = inside - (L.LIP - L.RIM_IN);
        let c = rimAt(X, Z);
        if (inside > 0) {
            // the inner wall gets darker and greener towards the liquid
            const px = clamp(X - X1 / 2, -half[0], half[0]), pz = clamp(Z - Z1 / 2, -half[1], half[1]);
            const q = liquidAt(px, pz, i), t = clamp(inside / (L.LIP - L.RIM_IN), 0, 1);
            const moss = smooth(t + .13 * drip.m[i], .3, .85), shade = .74 - .3 * t, foot = smooth(deep, -.03, .05);
            const dim = .5 + .5 * smooth(deep, -.05, 1.1);
            c = c.map((v, g) => {
                const wall = v * shade * (1 - moss * .72) + [ 30, 43, 17 ][g] * moss * .72;
                return wall * (1 - foot) + q[g] * dim * foot;
            });
        }
        for (let g = 0; g < 3; g++)
            m[i * 3 + g] = c[g];
    }
writePng(out, w, h, m);
console.log(out, w, h, 'px na jednostke w obrazie', S.toFixed(1));
