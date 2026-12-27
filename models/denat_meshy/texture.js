// node texture.js FOLDER PARTS low.mb low.uv A.png B.png : FOLDER = where the bake_*.bin files are.
// A = the colours of the Meshy model with closed eyes and without its flaws; B = the same picture with the colour and brightness of the texture used so far, never brighter than it
const fs = require('fs'), {readPng, writePng, lum} = require('./image.js'),
      {clamp, ramp, unit, dot, loadMb} = require('./mesh.js');
const {load, blur, spill, SIZE, N} = require('./atlas.js'), PARTS = require('./parts.js'), C = require('./colours.js');
const A = require('../../tools/anim_lib.js');
const [folder, parts, lowFile, uvFile, fileA, fileB] = process.argv.slice(2);
const {SKIN, HAIR, COAT, SHIRT, CHEST, JEANS, LEGS, BOOTS, NAMES} = PARTS;
const all = load(folder, +parts), {used, color, place, high, low} = all;

const noise = (x, y, z) => {
    const f = [ x, y, z ].map(Math.floor), t = [ x - f[0], y - f[1], z - f[2] ].map(v => v * v * (3 - 2 * v));
    let s = 0;
    for (let k = 0; k < 8; k++) {
        const c = [ k & 1, k >> 1 & 1, k >> 2 ],
              h = Math.sin((f[0] + c[0]) * 127.1 + (f[1] + c[1]) * 311.7 + (f[2] + c[2]) * 74.7) * 43758.5453;
        s += (h - Math.floor(h)) * c.reduce((r, v, e) => r * (v ? t[e] : 1 - t[e]), 1);
    }
    return s * 2 - 1;
};
const put = (i, rgb, k) => {
    for (let e = 0; e < 3; e++)
        color[i * 3 + e] += (rgb[e] - color[i * 3 + e]) * k;
};
const {hard} = PARTS.split(all);

// Meshy left a pattern of dots in the wound and in the worn denim
for (const [r, kinds, k] of [[ 2, [ CHEST ], .75 ], [ 1, [ JEANS, LEGS, SHIRT ], .6 ]]) {
    const soft = blur(used, color, 3, r);
    for (const i of used)
        if (kinds.includes(hard[i]))
            put(i, soft.subarray(i * 3, i * 3 + 3), k);
}

// grey spots between the fingers, bright ends of the strands of hair and a pale spot above the forehead
{
    const mean = [ 0, 0, 0, 0 ];
    for (const i of used)
        if (hard[i] === HAIR && lum(...color.subarray(i * 3, i * 3 + 3)) < 40) {
            mean[3]++;
            for (let e = 0; e < 3; e++)
                mean[e] += color[i * 3 + e];
        }
    const dark = mean.slice(0, 3).map(v => v / mean[3]), wide = blur(used, color, 3, 9),
          widest = blur(used, color, 3, 20);
    for (const i of used) {
        const [x, y, z] = place.subarray(i * 3, i * 3 + 3), [ r, g, b ] = color.subarray(i * 3, i * 3 + 3),
                     L = lum(r, g, b);
        if ((x < -12.4 || x > 14) && L > 55)
            put(i, [ 1, .84, .8 ].map(v => v * Math.min(L, 118)), ramp((.165 - (r - b) / r) / .06));
        const strand = z > -16.4 && z < (y < 5.2 ? -11 : -14.2) && y < 6.3 && Math.abs(x) < 4 &&
                       Math.hypot(x + .1, (y - 5.1) * .9) > 1.55 &&
                       (hard[i] === HAIR || (r - b < (y < 5.2 ? .26 : .19) * r &&
                                                (wide[i * 3] < (y < 4.4 ? 78 : 50) || widest[i * 3] < 68)));
        const spot = x < -1.2 && y > 4 && Math.abs(z + 19.72) < .28;
        if (strand || spot || (hard[i] === HAIR && z < -11))
            put(i, dark.map(v => v * (1 + .3 * noise(x * 9, y * 9, z * 1.5))), ramp((L - 34) / 14));
    }
}

// closed eyes: on a plane in front of the face, a = across, b = up the face
const FACE = unit([ -.75, 1, 0 ]), ACROSS = [ FACE[1], -FACE[0], 0 ];
const EYES = [
    {from : [ 3.05, 17.42 ], to : [ 4, 17.5 ], up : .19, down : .2},
    {from : [ 2.44, 17.42 ], to : [ 1.5, 17.4 ], up : .17, down : .19}
];
const onFace = i => {
    const p = place.subarray(i * 3, i * 3 + 3);
    return p[2] < -16 && p[2] > -19 && dot(p, FACE) > 4.4 ? [ dot(p, ACROSS), -p[2] ] : null;
};
for (const {from, to, up, down} of EYES) {
    const size = Math.hypot(to[0] - from[0], to[1] - from[1]),
          d = [ (to[0] - from[0]) / size, (to[1] - from[1]) / size ];
    const n = d[0] > 0 ? [ -d[1], d[0] ] : [ d[1], -d[0] ], list = [], lid = [ 0, 0, 0, 0 ];
    for (const i of used) {
        const q = onFace(i);
        if (!q)
            continue;
        const r = [ q[0] - from[0], q[1] - from[1] ], s = (r[0] * d[0] + r[1] * d[1]) / size,
              t = r[0] * n[0] + r[1] * n[1];
        if (s < -.25 || s > 1.25 || Math.abs(t) > .6)
            continue;
        list.push({i, s, t});
        if (s > .2 && s < .8 && t < -.27 && t > -.42) {
            lid[3]++;
            for (let e = 0; e < 3; e++)
                lid[e] += color[i * 3 + e];
        }
    }
    const tone = lid.slice(0, 3).map(v => v / lid[3]);
    console.log('oko', list.length, 'tekseli, powieka', tone.map(Math.round).join('/'));
    for (const {i, s, t} of list) {
        const arc = Math.sin(Math.PI * clamp(s, 0, 1)), top = up * Math.pow(arc, .7),
              shut = -down * .62 * Math.pow(arc, .8);
        const inside = ramp((top + .05 - t) / .07) * ramp((t + down * arc + .06) / .08) * ramp((s + .06) / .1) *
                       ramp((1.06 - s) / .1);
        const lift = t > shut ? Math.sin(Math.PI * clamp((t - shut) / (top - shut + .001), 0, 1)) : 0;
        const p = place.subarray(i * 3, i * 3 + 3),
              grain = 1 + .07 * noise(p[0] * 14, p[1] * 14, p[2] * 14) + .05 * noise(p[0] * 40, p[1] * 40, p[2] * 40);
        put(i, tone.map(v => v * (.86 + .26 * lift) * grain), inside);
        const line = Math.exp(-(((t - shut) / .024) ** 2)) * ramp((s + .04) / .12) * ramp((1.07 - s) / .12),
              fold = Math.exp(-(((t - top) / .03) ** 2)) * ramp(s / .2) * ramp((1.05 - s) / .2);
        put(i, tone.map(v => v * .22), .9 * line);
        put(i, tone.map(v => v * .5), .45 * fold);
    }
}

// folds, laces and strands of hair that the game mesh has no triangles for
const LIGHT = unit([ -.25, 1, -.35 ]);
for (const i of used) {
    const h = high.subarray(i * 3, i * 3 + 3), l = low.subarray(i * 3, i * 3 + 3);
    const k = clamp(1 + .3 * (dot(h, LIGHT) - dot(l, LIGHT)) - .16 * (1 - clamp(dot(h, l), 0, 1)), .7, 1.15);
    for (let e = 0; e < 3; e++)
        color[i * 3 + e] = Math.min(color[i * 3 + e] * k, 235);
}

const save = (file, a) => {
    const px = Buffer.alloc(N * 3);
    for (const i of used)
        for (let e = 0; e < 3; e++)
            px[i * 3 + e] = clamp(Math.round(a[i * 3 + e]), 0, 255);
    spill(used, px);
    writePng(file, SIZE, SIZE, px);
    return px;
};
const first = save(fileA, color);

const original = {
    P : [],
    T : [],
    I : []
};
for (const o of A.load(__dirname + '/../orig_all/denat.msh')) {
    original.I.push(...o.faces.flat().map(i => i + original.P.length / 3));
    o.verts.forEach(v => {
        original.P.push(...v.p);
        original.T.push(...v.uv);
    });
}
const game = C.table(C.samples({P : Float32Array.from(original.P), T : Float32Array.from(original.T), I : original.I},
    readPng(__dirname + '/../../textures/out_all/trup_wyzarty.png'), C.original));
const body = loadMb(lowFile), seen = fs.readFileSync(lowFile + '.seen'), raw = fs.readFileSync(uvFile);
const model = {
    P : new Float32Array(body.I.length * 3),
    T : new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)),
    I : Uint32Array.from({length : body.I.length}, (_, i) => i).filter(i => seen[Math.floor(i / 3)])
};
body.I.forEach((v, k) => model.P.set(body.P.subarray(v * 3, v * 3 + 3), k * 3));
const {weights, hard : kind} = PARTS.split({...all, color : Float32Array.from(color)});
const measure = px => C.table(C.samples(model, {w : SIZE, h : SIZE, rgb : px}, (at, rgb, k) => NAMES[kind[k]]));
const now = measure(first), K = NAMES.length;
const gains = NAMES.map((name, c) => {
    // old dried wounds stay darker and less red than the ones of the original
    const wound = c === CHEST || c === LEGS, hue = wound ? .2 : .55;
    const g = game[name], m = now[name];
    // part of the way to the hue of the game, and all the way to its brightness
    const aim = m.rgb.map((v, e) => (v / m.lum) * (1 - hue) + (g.rgb[e] / g.lum) * hue),
          bright = Math.min(g.lum * (wound ? .8 : .98), m.lum);
    const scale = bright / lum(...aim);
    return aim.map((v, e) => v * scale / m.rgb[e]);
});
const second = new Float32Array(N * 3);
for (const i of used)
    for (let e = 0; e < 3; e++) {
        let k = 0;
        for (let c = 0; c < K; c++)
            k += weights[i * K + c] * gains[c][e];
        second[i * 3 + e] = color[i * 3 + e] * k;
    }
const after = measure(save(fileB, second));
for (const name of [...NAMES, 'calosc'])
    console.log(name.padEnd(12), ...[[ 'gra', game ], [ 'A', now ], [ 'B', after ]].map(([ t,
        o ]) => `${t} ${o[name].lum.toFixed(1)} (${o[name].rgb.map(v => v.toFixed(0)).join('/')})`));
