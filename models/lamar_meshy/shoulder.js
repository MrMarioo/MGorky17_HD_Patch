// node shoulder.js in.msh out.msh : smooths the jagged points of the coat shoulders in the poses that raise the arms; everything outside them keeps its bytes
const fs = require('fs'), A = require('../../tools/anim_lib.js'),
      {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {dot, sub, add, times, len, ramp} = require('./common.js');
const [input, output] = process.argv.slice(2), B = A.bfr('../_test_anim/pliki/lamar.bfr');
const BODY = 2, LIMIT = .3, STEP = .4, SHARP = .06, REACH = 1.1, ROUNDS = 10, HOLD = .05, KEEP = .6;
// pistol, chowa, wyjmuje, grenade, salut
const FRAMES = [ 1395, 1402, 1410, 1418, 1425, 322, 1590, 1597, 1604, 978, 1705 ];

const chunks = readChunks(fs.readFileSync(input)),
      first = chunks.map((c, i) => c.type === 4 ? i : -1).filter(i => i >= 0)[BODY],
      body = parseObject(...[0, 1, 2, 3].map(k => chunks[first + k].raw));
const ids = new Map(), W = body.verts.map(v => {
    const k = A.key(v);
    return ids.get(k) ?? ids.set(k, ids.size).get(k);
}),
      n = ids.size, one = [];
W.forEach((w, i) => one[w] ??= i);
const rest = one.map(i => body.verts[i].p), near = rest.map(() => new Map());
body.faces.forEach(f => f.forEach((i, k) => {
    const a = W[i], b = W[f[(k + 1) % 3]], d = 1 / Math.max(.08, len(sub(rest[a], rest[b])));
    near[a].set(b, d);
    near[b].set(a, d);
}));
near.forEach(m => {
    const s = [...m.values() ].reduce((a, b) => a + b, 0);
    m.forEach((d, j) => m.set(j, d / s));
});
const isShoulder = p => Math.abs(p[0]) > 1.9 && Math.abs(p[0]) < 4.8 && p[1] > 9.4 && p[1] < 13.4;
const lap = (V, i) => {
    let r = V[i];
    near[i].forEach((d, j) => r = sub(r, times(V[j], d)));
    return r;
};
let weights = one.map(i => new Map(body.verts[i].w));
const blend = (k, w) => {
    const m = new Array(12).fill(0);
    w.forEach((v, b) => bones[k][b].forEach((x, i) => m[i] += x * v / 100));
    return m;
};
const bones = FRAMES.map(k => Array.from({length : B.nb}, (_, b) => B.mat(k, b)));
const turn = (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[3 + i] * p[1] + m[6 + i] * p[2]),
      pose = (m, p) => add(turn(m, p), m.slice(9));
const jagged = () => {
    const flat = rest.map((_, i) => len(lap(rest, i))), worst = new Float64Array(n);
    FRAMES.forEach((_, k) => {
        const V = rest.map((p, i) => pose(blend(k, weights[i]), p));
        rest.forEach((p, i) => {
            if (isShoulder(p))
                worst[i] = Math.max(worst[i], len(lap(V, i)) - flat[i]);
        });
    });
    return worst;
};
const start = jagged(), sharp = [...start.keys() ].filter(i => start[i] > SHARP);
const mask = rest.map(
          p => isShoulder(p)
                   ? sharp.reduce((m, i) => Math.max(m, ramp((REACH - len(sub(p, rest[i]))) / (REACH - .25))), 0)
                   : 0),
      list = [...mask.keys() ].filter(i => mask[i] > .01);

// ---- weights of the same points spread a little over the surface
for (let r = 0; r < ROUNDS; r++) {
    const next = list.map(i => {
        const w = new Map();
        near[i].forEach((d, j) => weights[j].forEach((v, b) => w.set(b, (w.get(b) ?? 0) + v * d * .5 * mask[i])));
        weights[i].forEach((v, b) => w.set(b, (w.get(b) ?? 0) + v * (1 - .5 * mask[i])));
        return w;
    });
    list.forEach((i, k) => weights[i] = next[k]);
}
list.forEach(i => {
    const l = [...weights[i] ].sort((a, b) => b[1] - a[1]).slice(0, 5), s = l.reduce((a, x) => a + x[1], 0),
          r = l.map(([ b, v ]) => [b, Math.round(v / s * 100)]).filter(x => x[1] > 0);
    r[0][1] += 100 - r.reduce((a, x) => a + x[1], 0);
    weights[i] = new Map(r);
});

// ---- one shift of every point in the model pose, fitted to all poses: smooth there, unchanged and small here
const around = [...new Set(list.flatMap(i => [i, ...near[i].keys()])) ], local = new Map(),
      take = i => local.get(i) ?? local.set(i, local.size).get(i);
around.forEach(take);
const links = around.map(i => [...near[i]].map(([ j, d ]) => [take(j), d])), points = [...local.keys() ],
      m = points.length;
const P0 = Float64Array.from(points.flatMap(i => rest[i])), D = new Float64Array(m * 3), G = new Float64Array(m * 3),
      V = new Float64Array(m * 3), free = Float64Array.from(points, i => mask[i] > .01 ? mask[i] : 0),
      flat = Float64Array.from(around, i => len(lap(rest, i))),
      T = FRAMES.map((_, k) => Float64Array.from(points.flatMap(i => blend(k, weights[i]))));
const e = new Float64Array(3);
const gather = (from, c) => {
    for (let x = 0; x < 3; x++) {
        e[x] = from[c * 3 + x];
        for (let l = 0; l < links[c].length; l++)
            e[x] -= from[links[c][l][0] * 3 + x] * links[c][l][1];
    }
};
const push = (t, i, s) => {
    for (let x = 0; x < 3; x++)
        G[i * 3 + x] +=
            s * (t ? t[i * 12 + x * 3] * e[0] + t[i * 12 + x * 3 + 1] * e[1] + t[i * 12 + x * 3 + 2] * e[2] : e[x]);
};
for (let r = 0; r < 600; r++) {
    for (let i = 0; i < m * 3; i++)
        G[i] = D[i] * HOLD / Math.max(.05, free[Math.floor(i / 3)]);
    for (const t of T) {
        for (let i = 0; i < m; i++)
            for (let x = 0; x < 3; x++)
                V[i * 3 + x] = t[i * 12 + 9 + x] + t[i * 12 + x] * (P0[i * 3] + D[i * 3]) +
                               t[i * 12 + 3 + x] * (P0[i * 3 + 1] + D[i * 3 + 1]) +
                               t[i * 12 + 6 + x] * (P0[i * 3 + 2] + D[i * 3 + 2]);
        for (let c = 0; c < around.length; c++) {
            gather(V, c);
            // detail of the model pose is kept, only what the pose adds is taken out
            const size = Math.hypot(e[0], e[1], e[2]),
                  extra = Math.max(0, size - flat[c]) / Math.max(1e-9, size) / T.length;
            push(t, c, extra);
            for (let l = 0; l < links[c].length; l++)
                push(t, links[c][l][0], -links[c][l][1] * extra);
        }
    }
    for (let c = 0; c < around.length; c++) {
        gather(D, c);
        push(null, c, KEEP);
        for (let l = 0; l < links[c].length; l++)
            push(null, links[c][l][0], -links[c][l][1] * KEEP);
    }
    for (let i = 0; i < m; i++) {
        const x = D[i * 3] - G[i * 3] * STEP, y = D[i * 3 + 1] - G[i * 3 + 1] * STEP,
              z = D[i * 3 + 2] - G[i * 3 + 2] * STEP,
              s = Math.min(1, LIMIT * free[i] / Math.max(1e-9, Math.hypot(x, y, z)));
        D[i * 3] = x * s;
        D[i * 3 + 1] = y * s;
        D[i * 3 + 2] = z * s;
    }
}
const shift = rest.map((_, i) => local.has(i) ? [...D.subarray(local.get(i) * 3, local.get(i) * 3 + 3) ] : [ 0, 0, 0 ]);
const moved = rest.map((p, i) => add(p, shift[i]).map(Math.fround)), changed = new Set(list);
rest.forEach((_, i) => rest[i] = moved[i]);
const end = jagged(), rms = l => Math.sqrt(sharp.reduce((s, i) => s + Math.max(0, l[i]) ** 2, 0) / sharp.length);
console.log('shoulders: sharp points', sharp.length, 'moved', list.length, 'sharpness', rms(start).toFixed(3), '->',
    rms(end).toFixed(3), 'longest shift', Math.max(...shift.map(len)).toFixed(2));
body.verts.forEach((v, i) => {
    if (changed.has(W[i])) {
        v.p = moved[W[i]];
        v.w = [...weights[W[i]] ];
    }
});
const raw = writeObject(body), res = chunks.map(c => c.raw);
[4, 5, 6, 7].forEach((type, k) => res[first + k] = raw[type]);
fs.writeFileSync(output, Buffer.concat(res));
