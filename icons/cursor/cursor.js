// node cursor.js : draws the 17 frames of mouse.spr again as clean shapes and writes mouse.hdi (4x) next to this file
'use strict';
const fs = require('fs'), path = require('path');
const SL = require('../../tools/spr_lib.js');
const {K, mix, clamp, step, hex, ramp, inside, edge, smooth, fit, pick, draw} = require('./raster.js');
const PACK = path.join(__dirname, '../../packs/sprite_nowe_potwory.dat');

function original() {
    const b = fs.readFileSync(PACK);
    for (let i = 0; i < b.readUInt32LE(0); i++) {
        const o = 32 + i * 128, a = b.readUInt32LE(o);
        if (b.toString('latin1', o + 16, o + 128).replace(/\0.*$/s, '').toLowerCase() === 'mouse.spr')
            return b.subarray(a, a + b.readUInt32LE(o + 4));
    }
    throw Error('no mouse.spr');
}

const LIGHT = [ -.6, -.8 ], DARK = hex('10302a');
const facing = (e, l = LIGHT) => e.nx * l[0] + e.ny * l[1];

// More contrast than the plain fit: the difference from a wider one is added back.
function crisp(im, x, y, dir, along, across, use, gain) {
    const a = fit(im, x, y, dir, along, across, use), b = fit(im, x, y, dir, along * 1.8, across * 2.8, use);
    return a.map((v, i) => v + (v - b[i]) * gain);
}

// Lit upper left edges and dark lower right edges, as on the old pictures.
function bevel(c, e, width, light, dark, from) {
    const k = 1 - step(width * .7, width * 1.2, e.d), f = facing(e, from);
    return mix(c, f > 0 ? light : dark, k * Math.min(1, Math.abs(f) * 1.6));
}

const RED = {
    tube : [ [ 15.55, hex('980000') ], [ 16.6, hex('d00c08') ], [ 17.7, hex('ff0000') ], [ 18.65, hex('ee0000') ] ],
    inner : [ hex('9c0000'), hex('c80808') ],
    blade : [
        [ 1, hex('e62c20') ], [ 3, hex('ea5824') ], [ 5, hex('f08a40') ], [ 7.5, hex('f69a48') ], [ 12, hex('f08a38') ],
        [ 14.3, hex('e66a30') ], [ 15.6, hex('d42420') ], [ 19, hex('d02420') ]
    ],
    rim : hex('520808')
};
const GREY = {
    tube : [ [ 15.55, hex('303030') ], [ 16.6, hex('525252') ], [ 17.7, hex('4c4e4c') ], [ 18.65, hex('464846') ] ],
    inner : [ hex('2c2e2c'), hex('3c3e3c') ],
    blade : [
        [ 1, hex('626262') ], [ 3, hex('747474') ], [ 5, hex('9c9c9c') ], [ 7.5, hex('aeaeae') ], [ 12, hex('9c9c9c') ],
        [ 14.3, hex('8c8c8c') ], [ 15.6, hex('545454') ], [ 19, hex('505050') ]
    ],
    rim : hex('3a1212')
};

// done: degrees of the outer ring, counted from the top to the left, that are already red.
function sight(done, st) {
    return (x, y) => {
        const dx = x - 22.5, dy = y - 22.5, r = Math.hypot(dx, dy);
        const u = 22.5 - Math.max(Math.abs(dx), Math.abs(dy)), v = Math.min(Math.abs(dx), Math.abs(dy)),
              w = Math.abs(u - 12.5);
        const cross = w < 3.5 && v < 3.5 && v < 3.5 - Math.max(0, w - .5) * 2.4;
        if (u >= 0 && u < 20 && (v < 1.5 || cross)) {
            const c = ramp(st.blade, u);
            if (u > 1 && u < 19 && v < .62)
                return mix(c, [ 255, 255, 255 ], .05 * (1 - v / .62));
            if (v < 2.5 && w < .62 - Math.max(0, v - 1.2) * .3)
                return mix(c, st.blade[0][1], step(1, 2.5, v));
            return st.rim;
        }
        if (r > 15.55 && r < 18.65) {
            const red = (Math.atan2(-dx, -dy) * 180 / Math.PI + 360) % 360 < done;
            return ramp((red ? RED : GREY).tube, r);
        }
        if (Math.abs(r - 13) < .62)
            return mix(st.inner[0], st.inner[1], step(12.5, 13.5, r));
        return null;
    };
}

const TIP = [ 1, 1 ], DX = 31 / 39.825, DY = 25 / 39.825;
const along = (x, y) => (x - TIP[0]) * DX + (y - TIP[1]) * DY;
const aside = (x, y) => (x - TIP[0]) * DY - (y - TIP[1]) * DX;

function arrow(im) {
    const all = smooth([
        [ .75, .75, 1 ], [ 6.5, 1.35 ], [ 13, 3.15 ], [ 21, 5.25 ], [ 27.2, 6.95 ], [ 29.3, 8 ], [ 30, 10 ],
        [ 30, 15.9 ], [ 29.4, 16.9 ], [ 28, 17.1, 1 ], [ 28.3, 18.7 ], [ 30.4, 21.6 ], [ 31.9, 25.9, 1 ],
        [ 27.9, 25.9, 1 ], [ 23.3, 23.2, 1 ], [ 22.9, 25.95, 1 ], [ 13.4, 25.95, 1 ], [ 6.8, 13.6 ], [ .85, 2.6, 1 ]
    ]);
    const cone = smooth([
        [ .75, .75, 1 ], [ 4.6, 2.5 ], [ 9.2, 5.2 ], [ 14.6, 6.5 ], [ 19, 8.8 ], [ 22.6, 10.2 ], [ 24.2, 12.6 ],
        [ 25.2, 16.2 ], [ 28.3, 18.7 ], [ 30.4, 21.6 ], [ 31.9, 25.9, 1 ], [ 27.9, 25.9, 1 ], [ 21.4, 21.9 ],
        [ 12, 22.8, 1 ], [ 6.8, 13.6 ], [ .85, 2.6, 1 ]
    ]);
    const arm = smooth([
        [ 3.2, .9, 1 ], [ 6.5, 1.35 ], [ 13, 3.15 ], [ 21, 5.25 ], [ 27.2, 6.95 ], [ 29.3, 8 ], [ 30, 10 ],
        [ 30, 15.9 ], [ 29.4, 16.9 ], [ 27.9, 17 ], [ 27, 16 ], [ 27, 11.4 ], [ 26.2, 9.2 ], [ 23.6, 7.6 ],
        [ 16.8, 5.5 ], [ 9, 3.6 ], [ 4.4, 2.3 ]
    ]);
    const gold = smooth([
        [ 19.6, 21.2, 1 ], [ 24, 21.3 ], [ 27.6, 23.4 ], [ 30.6, 25.9, 1 ], [ 27.9, 25.9, 1 ], [ 23.3, 23 ],
        [ 21.4, 22.4 ]
    ]);
    const rings = [ 14, 18.9, 23.8 ], part = t => rings.filter(r => t > r).length;
    const free = (u, v) => rings.every(r => Math.abs(along(u, v) - r) > .75);
    const inCone = (u, v) => inside(cone, u, v) && !inside(gold, u, v) && aside(u, v) > -.44 * along(u, v) + .5;
    const from = {
        gold : pick(im, (u, v) => inside(gold, u, v)),
        arm : pick(im, (u, v) => inside(arm, u, v)),
        plate : pick(im, (u, v) => v > 21.8 && u < 23 && !inside(gold, u, v) && !inCone(u, v)),
        rest : pick(im, (u, v) => !inside(arm, u, v) && !inside(cone, u, v) && v < 19),
        cone : [ 0, 1, 2, 3 ].map(s => pick(im, (u, v) => inCone(u, v) && free(u, v) && part(along(u, v)) === s))
    };
    return (x, y) => {
        if (!inside(all, x, y))
            return null;
        const t = along(x, y), p = aside(x, y), o = edge(all, x, y);
        let c;
        if (inside(gold, x, y))
            c = mix(crisp(im, x, y, .62, 1.5, .45, from.gold, .7), hex('ffc23c'), .25);
        else if (inside(cone, x, y)) {
            const s = part(t), left = p + .45 * t + .2;
            if (left < 1.05 && t < 26)
                c = ramp(
                    [
                        [ 0, hex('ffffff') ], [ 4, hex('d4f4ee') ], [ 10, hex('c4e8e2') ], [ 12.5, hex('dcb888') ],
                        [ 19, hex('e2aa6c') ], [ 21, hex('fff0a0') ], [ 25, hex('e8dc88') ]
                    ],
                    t);
            else {
                c = crisp(im, x, y, Math.atan2(DY, DX), 1.3, .5, from.cone[s], .9).map((v, i) => Math.max(v, DARK[i]));
                const near = Math.min(...rings.map(r => t - r).filter(q => q > 0), 9);
                c = mix(c, [ 255, 255, 255 ], .22 * (1 - step(.35, 1.1, near)) * step(1.2, 2.4, left));
            }
            const line = Math.min(...rings.map(r => Math.abs(t - r + .012 * p * p - .1)));
            if (left > .9 && t < 26)
                c = mix(c, mix(hex('06140f'), hex('3a2a10'), step(2, 5, -p) * step(18, 24, t)), 1 - step(.3, .5, line));
            const e = edge(cone, x, y);
            if (left > 1.5 && o.d > .8)
                c = mix(c, hex('0a2620'), .75 * (1 - step(.1, .6, e.d)));
        } else if (inside(arm, x, y)) {
            const e = edge(arm, x, y);
            c = mix(crisp(im, x, y, x > 26.5 ? Math.PI / 2 : .25, 2.2, .6, from.arm, .3), hex('5a8c80'), .5);
            c = bevel(c, e, .55, hex('8fc0b4'), hex('163a32'));
        } else if (y > 21 && x < 24)
            c = crisp(im, x, y, 0, 2, .42, from.plate, .5);
        else
            c = fit(im, x, y, .5, 1.6, .7, from.rest);
        return mix(c, hex('04100c'), .8 * (1 - step(.18, .42, o.d)) * step(1.5, 4, t));
    };
}

function gears() {
    // Fitted to the outline of the old picture; off = how far each tooth stands from an even spacing.
    const list = [
        {
            x : 11.59,
            y : 17.77,
            hx : 11.66,
            hy : 17.95,
            hole : 3.95,
            root : 8.14,
            tip : 10.75,
            at : .869,
            duty : .65,
            off : [ .02, .07, -.01, -.06, .05, .07, 0 ]
        },
        {
            x : 25.6,
            y : 8.7,
            hx : 25.94,
            hy : 8.98,
            hole : 3.05,
            root : 5.9,
            tip : 7.6,
            at : -.036,
            duty : .64,
            off : [ -.05, -.05, .07, -.035, -.07, 0, .06 ]
        }
    ];
    for (const g of list) {
        const p = [];
        for (let i = 0; i < 7; i++)
            for (const [a, r] of [[ -.5, g.root ], [ -g.duty / 2 - .05, g.root ], [ -g.duty / 2 + .06, g.tip ],
                     [ 0, g.tip ], [ g.duty / 2 - .06, g.tip ], [ g.duty / 2 + .05, g.root ]]) {
                const own = a === -.5 ? (g.off[i] + g.off[(i + 6) % 7]) / 2 : g.off[i],
                      q = g.at + own + (i + a) * 2 * Math.PI / 7;
                p.push([ g.x + r * Math.cos(q), g.y + r * Math.sin(q) ]);
            }
        g.p = p;
    }
    return (x, y) => {
        for (const g of [list[1], list[0]]) {
            const dx = x - g.hx, dy = y - g.hy, r = Math.hypot(dx, dy);
            if (r < g.hole || !inside(g.p, x, y))
                continue;
            const o = edge(g.p, x, y), h = {d : r - g.hole, nx : -dx / r, ny : -dy / r}, mid = (g.hole + g.root) / 2;
            let c = mix(hex('528b75'), hex('3e6d5c'), step(-8, 8, dx + dy));
            c = mix(c, hex('2c5246'), .55 * (1 - step(.25, .5, Math.abs(r - mid))));
            c = bevel(c, h, .75, hex('62a890'), hex('24403a'));
            return bevel(c, o, .8, hex('6cbca0'), hex('223a34'));
        }
        return null;
    };
}

function hand(im, curve, dir, light, extra) {
    const p = smooth(curve), own = pick(im, u => !extra || u > 11.5);
    return (x, y) => {
        const e = extra && extra(x, y);
        if (e)
            return e;
        if (!inside(p, x, y))
            return null;
        const o = edge(p, x, y), a = dir(x, y);
        const c = crisp(im, x, y, a, 1.4, .55, own, .8);
        return bevel(c, o, .5, mix(c, hex('8cdcc0'), .42), mix(c, hex('081a15'), .75), light);
    };
}

const PALM = [
    [ 0, 7.9, 1 ], [ 2.6, 9.4 ], [ 6, 11.6 ], [ 10, 12.9 ], [ 15, 13.9 ], [ 18.4, 13.9 ], [ 19.1, 13 ], [ 18.2, 11.9 ],
    [ 15.4, 11.2 ], [ 12.6, 9.7 ], [ 10.4, 8.5 ], [ 10, 7 ], [ 11, 5.95 ], [ 14, 6.05 ], [ 17.4, 7.6 ], [ 22, 8.2 ],
    [ 26, 9.7 ], [ 29, 11.6 ], [ 31.6, 13.7 ], [ 34.95, 14.3, 1 ], [ 34.95, 20.3, 1 ], [ 31, 20.9 ], [ 24, 21 ],
    [ 19.4, 21.6 ], [ 17, 21.9 ], [ 15.6, 20.5 ], [ 12.4, 18.9 ], [ 7.7, 17.9 ], [ 5, 16.1 ], [ 2.8, 13.9 ],
    [ .9, 12.5 ], [ 0, 11, 1 ]
];
const WAVE = [
    [ 10.3, 1.2 ], [ 13, 1 ], [ 16, 2.1 ], [ 19.6, 4 ], [ 22.3, 6.4 ], [ 25, 9.5 ], [ 28, 12.6 ], [ 29.7, 15 ],
    [ 30, 18.5 ], [ 30.2, 23 ], [ 30.95, 26 ], [ 30.95, 34.95, 1 ], [ 23.6, 34.95, 1 ], [ 22.7, 31.5 ], [ 20.8, 27.2 ],
    [ 17.6, 23 ], [ 15.4, 19.6 ], [ 14.4, 16 ], [ 13.1, 13.6 ], [ 13.6, 12.1 ], [ 15.6, 11.9 ], [ 18, 13 ],
    [ 19.8, 15.2 ], [ 21, 17.6 ], [ 22, 18 ], [ 21.8, 16.7 ], [ 20, 13.8 ], [ 18, 10.5 ], [ 15.9, 7.7 ], [ 13, 5.4 ],
    [ 10.8, 3.4 ]
];
const SIGN = [
    [ .85, 20.2 ], [ 5.75, 14.95 ], [ 7, 14.95 ], [ 7, 18 ], [ 11, 18 ], [ 11, 24 ], [ 7, 24 ], [ 7, 26 ], [ 5.75, 26 ],
    [ .85, 20.8 ]
];

function sign(x, y) {
    return x < 12 && inside(SIGN, x, y) ? bevel(mix(hex('427866'), hex('356254'), step(18, 24, y)), edge(SIGN, x, y),
                                              .75, hex('5cc8a2'), hex('204236'))
                                        : null;
}

function door(im) {
    const frame =
        [ [ 5.6, 4.3 ], [ 12, 5.2 ], [ 17, 6.35 ], [ 21, 7.2 ], [ 21, 34.8 ], [ 17, 36.1 ], [ 12, 37.2 ], [ 5.6, 38 ] ];
    const hole = [ [ 12.7, 7.6 ], [ 20, 8.6 ], [ 20, 33.6 ], [ 12.7, 34.4 ] ];
    const leaf = [ [ 2, 1 ], [ 5.4, 1 ], [ 11, 4.7 ], [ 11, 37.3 ], [ 5.4, 43 ], [ 2, 43 ] ];
    const face = [ [ 5, 3.2 ], [ 10, 6.4 ], [ 10, 35.4 ], [ 5, 40.2 ] ];
    const out = [
        [ 16.9, 19.5 ], [ 25.4, 12 ], [ 27, 12 ], [ 27, 15 ], [ 30.6, 14.5 ], [ 38, 13 ], [ 38, 31.1 ], [ 28, 25.9 ],
        [ 28, 28 ], [ 25.4, 28 ]
    ];
    const stripes = [
        [ 5, hex('2a463b') ], [ 5.85, hex('305245') ], [ 6.15, hex('4c8872') ], [ 7, hex('5aa088') ],
        [ 7.7, hex('48806c') ], [ 8.2, hex('22402f') ], [ 9.4, hex('1c3228') ], [ 10, hex('182c24') ]
    ];
    // The dark dots between the rivets, read from the old picture.
    const lum = (u, v) => im.rgb[(v * im.w + u) * 3 + 1], dots = [];
    for (const u of [4, 10])
        for (let v = 5; v < 38; v++)
            if (lum(u, v) < 52)
                dots.push([ u + .5, v + .5 ]);
    return (x, y) => {
        if (inside(out, x, y)) {
            const e = edge(out, x, y);
            let c = mix(hex('7e8b86'), hex('68746f'), step(14, 28, y));
            c = mix(c, hex('9aa6a2'), .5 * (1 - step(0, 5, Math.abs((x - 17) * .66 + (y - 19.5)) - 1)));
            return bevel(c, e, .85, hex('f0f8f6'), hex('26383a'));
        }
        if (inside(leaf, x, y)) {
            const e = edge(leaf, x, y);
            if (inside(face, x, y)) {
                let c = ramp(stripes, x);
                c = mix(c, hex('1c3228'), .45 * (1 - step(8, 22, y)));
                return mix(c, hex('10201a'), .8 * (1 - step(.15, .5, edge(face, x, y).d)));
            }
            let c = x < 3.05 ? hex('262a22') : mix(hex('4f8c78'), hex('3e6e5e'), step(20, 40, y));
            const top = y < 6 || y > 37;
            if (!top && x > 3.05) {
                const side = Math.abs(x - (x < 5.1 ? 4.5 : 10.5));
                c = x < 5.1 ? mix(hex('62a48c'), hex('4a806c'), step(10, 34, y)) : hex('477a69');
                c = mix(c, hex('2c4a3f'), step(.36, .52, side));
                if (side < .5 && dots.some(([ u, v ]) => Math.abs(x - u) < 1 && Math.abs(y - v) < .4))
                    c = hex('0c1e1a');
            }
            if (top && x > 4 && Math.abs(((x + 40) * 1 % 2.2) - 1.1) < .38 && e.d > .75 && e.d < 1.6)
                c = hex('14302a');
            return x < 3.05 || !top ? c : bevel(c, e, .6, hex('8cc4b0'), hex('4a7c6a'));
        }
        if (inside(frame, x, y)) {
            if (inside(hole, x, y))
                return [ 0, 0, 0 ];
            const c = x > 19.9 ? hex('325a4c') : mix(hex('16261f'), hex('254238'), step(13, 18, x));
            return bevel(c, edge(frame, x, y), .45, hex('3a6a5a'), hex('2c5448'));
        }
        return null;
    };
}

function plus() {
    const p = [
        [ 8.3, 1 ], [ 15.7, 1 ], [ 16, 1.3 ], [ 16, 8 ], [ 22.7, 8 ], [ 23, 8.3 ], [ 23, 16.7 ], [ 22.7, 17 ],
        [ 16, 17 ], [ 16, 22.7 ], [ 15.7, 23 ], [ 8.3, 23 ], [ 8, 22.7 ], [ 8, 17 ], [ 1.3, 17 ], [ 1, 16.7 ],
        [ 1, 8.3 ], [ 1.3, 8 ], [ 8, 8 ], [ 8, 1.3 ]
    ];
    return (x, y) => {
        if (!inside(p, x, y))
            return null;
        const e = edge(p, x, y), up = facing(e) > 0;
        let c = mix(hex('86452f'), hex('773a27'), step(2, 22, y));
        c = mix(c, up ? hex('8c4d36') : hex('70342a'), 1 - step(1.7, 2.1, e.d));
        return mix(c, up ? mix(hex('c4866f'), hex('ac6c54'), step(4, 20, y)) : hex('36190f'), 1 - step(.9, 1.1, e.d));
    };
}

const SWEEP = [ 0, 27.5, 90, 122, 180, 205, 229, 270, 319, 361 ];

function main() {
    const spr = original(), old = SL.read(spr).fr.map(f => SL.img(f));
    const paint = [
        arrow(old[0]), sight(361, RED), gears(), hand(old[3], PALM, x => x > 20 ? .15 : .45, [ -.6, .8 ]), door(old[4]),
        hand(old[5], WAVE,
            (x, y) => y > 22   ? 1.35
                      : y > 12 ? 1
                               : .75,
            [ .7, -.7 ], sign),
        plus(), ...SWEEP.map((a, i) => sight(a, i ? RED : GREY))
    ];
    const head = Buffer.alloc(40);
    head.write('HDI1', 0, 'latin1');
    head.writeUInt32LE(old.length, 4);
    spr.copy(head, 8, 0, 32);
    const parts = [ head ];
    old.forEach((f, i) => {
        const size = Buffer.alloc(12);
        [f.w, f.h, K].forEach((v, k) => size.writeUInt32LE(v, k * 4));
        parts.push(size, draw(f.w, f.h, paint[i]));
    });
    const out = Buffer.concat(parts);
    fs.writeFileSync(path.join(__dirname, 'mouse.hdi'), out);
    console.log('frames', old.length, 'bytes', out.length);
}

if (require.main === module)
    main();
module.exports = {original};
