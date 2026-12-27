// node tekstura.js VIEW_DIR out.png : version A of the texture. The front and the roof come straight from the Meshy model, the side walls and the back get its plain navy metal, its rust and the painted layout of the original
const L = require('./lib.js'), {clamp, mix, step, lum, noise, fbm, sample, blur, polygon} = L,
      U = require('./uklad.js'), quilt = require('./latki.js'), {wall} = require('./oryginal.js'),
      draw = require('./rysunek.js');
const [dir, out] = process.argv.slice(2), {W, D, FIELDS, HW, HULL, Y0, FRONT, GROOVE, SIDE} = U, PAD = 8;
const GOLD = [ 214, 162, 26 ], CREAM = [ 200, 166, 100 ], WORN = [ 150, 138, 126 ], INK = [ 13, 13, 19 ];

// Meshy covered everything with a dotted weave; blurring joins the dots, the smooth yellow paint keeps its sharp edges
const view = name => {
    const m = L.readPng(dir + '/v_' + name + '.png'), src = Float32Array.from(m.rgb),
          soft = blur(src, m.w, m.h, 3, 1.9), wide = blur(soft, m.w, m.h, 3, 5), rgb = new Float32Array(src.length);
    for (let i = 0; i < m.w * m.h; i++) {
        const k = i * 3, keep = .12 + .7 * step(60, 110, soft[k] - soft[k + 2]);
        for (let g = 0; g < 3; g++)
            rgb[k + g] =
                clamp(soft[k + g] + keep * (src[k + g] - soft[k + g]) + .35 * (soft[k + g] - wide[k + g]), 0, 255);
    }
    return {w : m.w, h : m.h, rgb};
};
const V = Object.fromEntries([ 'front', 'slope', 'right', 'left', 'back', 'top' ].map(n => [n, view(n)]));
const look = (name, x, y) => sample(V[name], ...U.inView(x, y));

const atlas = Buffer.alloc(W * W * 3);
const field = (name, color) => {
    const f = FIELDS[name], w = Math.round(f.w * D), h = Math.round(f.h * D), im = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const c = color((x + .5) / D, (y + .5) / D, (y * w + x) * 3);
            for (let g = 0; g < 3; g++)
                im[(y * w + x) * 3 + g] = c[g];
        }
    for (let y = -PAD; y < h + PAD; y++)
        for (let x = -PAD; x < w + PAD; x++) {
            const k = (clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)) * 3,
                  [ px, py ] = f.turned ? [ f.x + y, f.y + w - 1 - x ] : [ f.x + x, f.y + y ];
            for (let g = 0; g < 3; g++)
                atlas[(py * W + px) * 3 + g] = Math.round(clamp(im[k + g], 0, 255));
        }
};
const twice = f => (a, b) => {
    const r = [ 0, 0, 0 ];
    for (const [x, y] of [[ -.25, -.25 ], [ .25, -.25 ], [ -.25, .25 ], [ .25, .25 ]])
        f(a + x / D, b + y / D).forEach((c, g) => r[g] += c / 4);
    return r;
};
const blend = (a, b, k) => a.map((x, g) => mix(x, b[g], k));
const times = (a, k) => a.map(x => x * k);

const {pocket, hole, flapY} = FRONT, HOLLOW = {
    x0 : 380,
    x1 : 624,
    y0 : 884,
    y1 : 974
};
field('front', twice((a, b) => {
    const s = a - HW;
    if (b < U.SLOPE)
        return look('slope', ...U.slopePx(s, U.SLOPE - b));
    const y = U.YC - (b - U.SLOPE);
    let [x, r] = U.flatPx(s, y);
    if (s > hole.z0 && s < hole.z1 && y > hole.y0 && y < hole.y1) {
        const u = (s - hole.z0) / (hole.z1 - hole.z0), v = (hole.y1 - y) / (hole.y1 - hole.y0);
        return times(look('front', mix(HOLLOW.x0, HOLLOW.x1, u), mix(HOLLOW.y0, HOLLOW.y1, v)), mix(.16, .42, v));
    }
    const under = s > pocket.z0 && s < pocket.z1 && y < flapY && y > pocket.y0;
    if (under && r > 916 && r < 931)
        r = 932 + (r - 916) * .4;
    const c = look('front', x, r);
    return under ? times(c, .1 + .75 * step(flapY - .5, pocket.y0 + .1, y) ** 2) : c;
}));

// roof: the lid unfolded, chamfer and band around the top
const TOP = 2, CHAMFER = 1.2, BAND = .8, PX = {
    x0 : 155,
    x1 : 564,
    y0 : 414,
    y1 : 675,
    ox0 : 132,
    ox1 : 588,
    oy0 : 377,
    oy1 : 708
};
field('roof', twice((a, b) => {
    const w = FIELDS.roof.w, h = FIELDS.roof.h, ex = Math.max(TOP - a, a - w + TOP),
          ey = Math.max(TOP - b, b - h + TOP), e = Math.max(ex, ey, 0), u = (a - TOP + e) / (w - 2 * TOP + 2 * e),
          v = (b - TOP + e) / (h - 2 * TOP + 2 * e);
    if (e <= CHAMFER) {
        const k = e / CHAMFER;
        return look('top', mix(mix(PX.x0, PX.ox0, k), mix(PX.x1, PX.ox1, k), u),
            mix(mix(PX.y0, PX.oy0, k), mix(PX.y1, PX.oy1, k), v));
    }
    const row = mix(74, 94, (e - CHAMFER) / BAND);
    if (ey >= ex)
        return b > h / 2 ? look('front', mix(131, 589, u), row) : look('back', mix(131, 589, 1 - u), row);
    return a > w / 2 ? look('right', mix(683, 355, v), row) : look('left', mix(37, 366, v), row);
}));

// plain navy metal of the Meshy side wall, without its panel lines, screws and swoosh
const metal = (() => {
    const w = 640, h = 1090, S = 700 / 19.6 / D, rgb = new Float32Array(w * h * 3), ok = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const X = 60 + x * S, Y = 110 + y * S, edge = 378 - (Y - 97) * .466, c = look('right', X, Y);
            ok[y * w + x] = Y < 725 ? Y > 122 && X < 628 && X > edge + (Y < 540 ? 95 : 42)
                                    : Y > 775 && Y < 1150 && X > 95 && X < 430;
            for (let g = 0; g < 3; g++)
                rgb[(y * w + x) * 3 + g] = c[g];
        }
    return {w, h, rgb, ok};
})();
const navy = [ 0, 0, 0 ];
{
    let n = 0;
    for (let i = 0; i < metal.ok.length; i++)
        if (metal.ok[i]) {
            n++;
            for (let g = 0; g < 3; g++)
                navy[g] += metal.rgb[i * 3 + g];
        }
    navy.forEach((x, g) => navy[g] = x / n);
}

// rust and mud of the band above the floor on the front of the Meshy model, spread over a sheet of its own
const SHEET = {
    w : 1100,
    h : 640
};
const sheet = (() => {
    const w = 640, h = 66, rgb = new Float32Array(w * h * 3), ok = new Uint8Array(w * h).fill(1), S = 700 / 19.6 / D;
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
            look('front', 52 + x * S, 1295 + y * S).forEach((c, g) => rgb[(y * w + x) * 3 + g] = c);
    return {...SHEET, rgb : quilt({w, h, rgb, ok}, SHEET.w, SHEET.h, L.random(5), 50, 18)};
})();
const fold = (x, n) => {
    const t = (x / n % 2 + 2) % 2;
    return (t > 1 ? 2 - t : t) * n;
};
const rust = (x, y) => sample(sheet, fold(x * D, SHEET.w), fold((y - Y0 + .3) * D, SHEET.h));
const mud = (x, y, shift) => times(rust(x + shift, y), .75 + .5 * fbm(x * .5, y * .8, 44));
const muddy = (x, y, seed) =>
    step(-1.7, -2.9, y + 2.4 * (fbm(x * .55, y * .7, seed) - .5) + .9 * (fbm(x * 2.7, y * 2.7, seed + 9) - .5));

const plain = (name, seed) =>
    quilt(metal, Math.round(FIELDS[name].w * D), Math.round(FIELDS[name].h * D), L.random(seed));
const outline =
          [ [ HULL.x0, Y0 ], [ HULL.x1, Y0 ], [ HULL.x1, U.YT ], [ U.hullFront(U.YT), U.YT ], [ HULL.x0, HULL.yc ] ],
      inOutline = polygon(outline), trench = polygon([
          [ GROOVE[0].x, -9 ], [ GROOVE[0].x, GROOVE[0].y ], [ 20, GROOVE[0].at(20) ], [ 20, GROOVE[1].at(20) ],
          [ GROOVE[1].x, GROOVE[1].y ], [ GROOVE[1].x, -9 ]
      ]);

// heads of the screws that zloz.js puts on this wall, u runs along the wall
const bolts = (c, name, u, y) => {
    for (const s of U.SCREWS)
        if (s.wall === name) {
            const l = Math.hypot(u - s.u, y - s.v) / s.r;
            if (l > 2)
                continue;
            const head = times(blend(WORN, [ 178, 166, 146 ], fbm(u * 9, y * 9, 77)), mix(1.1, .55, step(.35, 1, l)));
            c = blend(times(c, mix(.4, 1, step(.9, 1.9, l))), blend(head, c, .3), step(1.08, .94, l));
            c = times(c, 1 - .6 * step(.95, .8, l) * step(.16, .06, Math.abs((u - s.u) * .8 + (y - s.v) * .6) / s.r));
        }
    return c;
};
const side = (name, seed, extra) => {
    const base = plain(name, seed), w = Math.round(FIELDS[name].w * D), h = Math.round(FIELDS[name].h * D),
          soft = blur(base, w, h, 3, 6), sg = name === 'right' ? 1 : -1, art = draw(V.slope, name, seed);
    field(name, (a, b, k) => {
        const x = sg * (a - HW), y = U.height(b), own = [ base[k], base[k + 1], base[k + 2] ],
              fine = lum(own) - lum([ soft[k], soft[k + 1], soft[k + 2] ]);
        let c = own;
        const dust = name === 'right' ? step(3.2, -.8, y + 3 * (fbm(x * .35, y * .5, seed) - .5))
                                      : step(6.5, 1.5, y + 4 * (fbm(x * .3, y * .4, seed) - .5));
        if (dust > 0) {
            const px = name === 'right' ? mix(97, 630, (x + HW) / 2 / HW) : mix(90, 620, (HW - x) / 2 / HW);
            c = blend(c,
                look(name, px,
                    name === 'right' ? 1140 + fold(1352 - (y - Y0) / U.STRAIGHT - 1140, 208)
                                     : 1008 + fold(1352 - (y - Y0) / U.STRAIGHT - 1008, 340)),
                dust);
        }
        c = extra(c, x, y);

        const d = -inOutline(x, y), paint = art.paint(x, y);
        c = times(c, 1 - paint.dark);
        const under = c;
        if (paint.k > 0) {
            const tone = .8 + .42 * fbm(x * .5, y * .35, seed + 20) - .13 * fbm(x * 3, y * .8, seed + 21),
                  p = times(blend(GOLD, CREAM, paint.cream), tone * paint.shade),
                  grain = clamp(1 + fine / 110, .7, 1.25);
            const dirt = clamp(step(6, 30, fine) * .6 + dust * .35);
            c = blend(blend(under, times(p, grain), paint.k), times(under, .95), paint.k * dirt);
        }
        for (const s of art.lines(x, y, paint.k))
            c = blend(c, s.color, s.k);

        const r = -trench(x, y), cut = Math.min(r, d - SIDE.rim);
        if (cut > -.03)
            c = blend(times(c, .5), times(INK, .8 + .7 * fbm(x * 1.5, y * 1.5, seed + 30)), step(-.03, .06, cut) * .94);
        else if (d > SIDE.rim)
            c = blend(c, WORN, (.6 * step(-.16, -.09, r)) * step(.42, .62, fbm(x * 1.6, y * 1.6, seed + 31)));

        c = blend(c, mud(x, y, name === 'right' ? 9.2 : 20.5), .93 * muddy(x, y, seed + 40));
        return bolts(edges(c, d, x, y, seed), name, x, y);
    });
};
// worn outer edge, shadow and light line where the panel drops below the frame
const edges = (c, d, x, y, seed) => {
    if (d < 0)
        return blend(times(blend(c, navy, .6), .62), WORN,
            .5 * step(-.1, -.02, d) * step(.4, .6, fbm(x * 1.4, y * 1.4, seed + 50)));
    const e = d - SIDE.rim;
    if (e > 0)
        return times(c, mix(.45, 1, step(-.05, .55, e)));
    c = blend(c, WORN, .75 * step(.15, .06, Math.abs(d - .06)) * step(.36, .56, fbm(x * 1.3, y * 1.3, seed + 51)));
    return blend(c, WORN, .55 * step(-.1, -.03, e) * step(.42, .6, fbm(x * 1.5, y * 1.5, seed + 52)));
};

side('right', 11, (c, x, y) => {
    const d = Math.hypot((x - 6.5) / 2.3, (y - 13.1) / 1.7) + 2.1 * (fbm(x * .8, y * .8, 71) - .5) +
              .35 * (fbm(x * 3, y * 3, 72) - .5);
    return blend(blend(c, times(rust(x + 3, y - 8), .32), step(1.12, .95, d)), times(rust(x + 3, y - 8), .72),
        .9 * step(.95, .5, d));
});
side('left', 23, (c, x, y) => {
    const d = Math.hypot((x - 5.6) / 4.6, (y - 9) / 4.6) + 1.3 * (fbm(x * .5, y * .5, 81) - .5) +
              .4 * (fbm(x * 2.2, y * 2.2, 82) - .5);
    return blend(c, times(c, .34), .9 * step(1.15, .35, d));
});

const sooty = wall('back', .3), backBase = plain('back', 37), backEdge = polygon([
    [ -HW + .05, Y0 ], [ HW - .05, Y0 ], [ HW - .05, HULL.yc ], [ U.hullSide(U.YT), U.YT ], [ -U.hullSide(U.YT), U.YT ],
    [ -HW + .05, HULL.yc ]
]);
field('back', (a, b, k) => {
    const s = a - HW, y = U.YT - b, seed = 61;
    let c = [ backBase[k], backBase[k + 1], backBase[k + 2] ];
    const dust = step(5.4, 1.2, y + 5 * (fbm(s * .28, y * .35, seed) - .5));
    if (dust > 0)
        c = blend(
            c, look('back', mix(84, 636, a / 2 / HW), 1008 + fold(1350 - (y - Y0) / U.STRAIGHT - 1008, 340)), dust);
    c = blend(c, mud(s, y, 14.8), .93 * muddy(s, y, seed + 40));
    const wx = 1.6 * (fbm(s * .9, y * .9, seed + 2) - .5) + .5 * (fbm(s * 3.5, y * 3.5, seed + 3) - .5),
          wy = 1.6 * (fbm(s * .9, y * .9, seed + 4) - .5) + .5 * (fbm(s * 3.5, y * 3.5, seed + 5) - .5),
          o = sooty(a + wx, b + wy) || [ 40, 40, 90 ], low = step(16, 13, y);
    const orange = low * step(6, 30, o[0] - o[2]) * step(22, 45, lum(o)) * step(16, 9, y);
    c = blend(c, times(rust(s + 14.8, y), .85), .8 * orange);
    c = blend(c, times(c, .15), low * step(62, 14, Math.max(...o)) * (.62 + .36 * fbm(s * 1.6, y * 1.6, seed + 6)));
    const line = Math.abs(y - 23.87 - .05 * Math.sin(s * .9) - .06 * (noise(s * 1.5, 0, seed + 7) - .5)),
          span = step(6.6, 3, Math.abs(s + .1));
    c = blend(c, [ 150, 146, 150 ],
        .85 * span * step(.13 * span + .02, .02, line) * step(.12, .4, fbm(s * 2.4, y * 9, seed + 8)));
    for (const q of draw.scratches(s, y, 'back'))
        c = blend(c, q.color, q.k);
    return bolts(edges(c, -backEdge(s, y), s, y, seed), 'back', -s, y);
});

field('dark', (a, b) => times(blend(navy, INK, .5), (.62 - .16 * b) * (.75 + .5 * fbm(a, b, 95))));
field('bottom', (a, b) => times(mud(a, Y0 + .4 + b * .4, 5), .55));
L.save(out, W, W, atlas);
console.log(out, 'granat blachy', navy.map(x => x.toFixed(0)).join(' '));
