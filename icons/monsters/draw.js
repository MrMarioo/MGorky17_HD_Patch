// render(parts, pose, K, SS, light) draws the posed models with the camera found by fit_pose.js.
// Returns premultiplied RGBA floats, 92*K x 85*K, with the projected bounds in icon pixels (box).
// ref = centre and size used for the perspective, from frameOf() of the original model.
'use strict';
const S = require('./scene.js');
const W = 92, H = 85;

function normals(o, V) {
    const key = o.verts.map(v => v.p.map(x => x.toFixed(3)).join()), sum = new Map();
    let volume = 0;
    for (const f of o.faces) {
        const r = f.map(i => o.verts[i].p), p = f.map(i => V[i]);
        volume += S.dot(r[0], S.cross(r[1], r[2]));
        const n = S.cross(p[1].map((v, i) => v - p[0][i]), p[2].map((v, i) => v - p[0][i]));
        for (const i of f) {
            const g = sum.get(key[i]) || [ 0, 0, 0 ];
            sum.set(key[i], g.map((v, k) => v + n[k]));
        }
    }
    const sign = volume < 0 ? -1 : 1;
    return key.map(k => S.norm((sum.get(k) || [ 0, 1, 0 ]).map(v => v * sign)));
}

function frameOf(parts, frames) {
    const lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ];
    parts.forEach((m, i) => S.pose(m, frames[i]).forEach(o => o.forEach(p => p.forEach((v, k) => {
        lo[k] = Math.min(lo[k], v);
        hi[k] = Math.max(hi[k], v);
    }))));
    return {c : lo.map((v, i) => (v + hi[i]) / 2), size : Math.hypot(...lo.map((v, i) => hi[i] - v))};
}

function render(parts, q, ref, K, SS, light) {
    const w = W * K * SS, h = H * K * SS, z = new Float32Array(w * h).fill(-1e9), C = new Float32Array(w * h * 3);
    const {F, R, U} = S.camera(q), {c, size} = ref, s = q.s * K * SS;
    const mix = (a, b, d) => S.norm(U.map((u, i) => u * a + F[i] * b + R[i] * d));
    const key = mix(...light.key), fill = mix(...light.fill), rim = mix(...light.rim),
          half = S.norm(key.map((v, i) => v + F[i]));
    const box = [ 1e9, 1e9, -1e9, -1e9 ];
    parts.forEach((m, mi) => S.pose(m, q.frames[mi]).forEach((V, oi) => {
        const {o, t} = m.objects[oi], N = normals(o, V);
        const Q = V.map(p => {
            const d = p.map((v, i) => v - c[i]), depth = S.dot(d, F), g = 1 / (1 - depth / size * (q.persp || 0));
            const base = q.persp ? [ 0, 0 ] : [ S.dot(c, R), -S.dot(c, U) ];
            return [
                (S.dot(d, R) * g + base[0]) * s + q.ox * K * SS, (-S.dot(d, U) * g + base[1]) * s + q.oy * K * SS, depth
            ];
        });
        for (const f of o.faces) {
            const [a, b, e] = f.map(i => Q[i]), n = f.map(i => N[i]), uv = f.map(i => o.verts[i].uv);
            const D = (b[1] - e[1]) * (a[0] - e[0]) + (e[0] - b[0]) * (a[1] - e[1]);
            for (const p of [a, b, e]) {
                box[0] = Math.min(box[0], p[0] / K / SS);
                box[1] = Math.min(box[1], p[1] / K / SS);
                box[2] = Math.max(box[2], p[0] / K / SS);
                box[3] = Math.max(box[3], p[1] / K / SS);
            }
            if (Math.abs(D) < 1e-9)
                continue;
            const y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], e[1]) - .5)),
                  y1 = Math.min(h - 1, Math.floor(Math.max(a[1], b[1], e[1]) - .5)),
                  x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], e[0]) - .5)),
                  x1 = Math.min(w - 1, Math.floor(Math.max(a[0], b[0], e[0]) - .5));
            for (let y = y0; y <= y1; y++)
                for (let x = x0; x <= x1; x++) {
                    const px = x + .5, py = y + .5, p = ((b[1] - e[1]) * (px - e[0]) + (e[0] - b[0]) * (py - e[1])) / D,
                          r = ((e[1] - a[1]) * (px - e[0]) + (a[0] - e[0]) * (py - e[1])) / D, g = 1 - p - r;
                    if (p < 0 || r < 0 || g < 0)
                        continue;
                    const i = y * w + x, d = p * a[2] + r * b[2] + g * e[2];
                    if (d <= z[i])
                        continue;
                    z[i] = d;
                    const m = S.norm([ 0, 1, 2 ].map(k => p * n[0][k] + r * n[1][k] + g * n[2][k]));
                    const l = light.ambient + light.keyPower * Math.max(0, S.dot(m, key)) +
                              light.fillPower * Math.max(0, S.dot(m, fill));
                    const back =
                        light.rimPower * Math.pow(1 - Math.max(0, S.dot(m, F)), 2) * Math.max(0, S.dot(m, rim));
                    const sp = light.gloss * Math.pow(Math.max(0, S.dot(m, half)), 30);
                    const tx = (p * uv[0][0] + r * uv[1][0] + g * uv[2][0]) * t.w,
                          ty = (p * uv[0][1] + r * uv[1][1] + g * uv[2][1]) * t.h;
                    const o3 = (Math.min(t.h - 1, Math.max(0, Math.floor(ty))) * t.w +
                                   Math.min(t.w - 1, Math.max(0, Math.floor(tx)))) *
                               3;
                    for (let k = 0; k < 3; k++)
                        C[i * 3 + k] = t.rgb[o3 + k] / 255 * (l + back * light.rimColour[k]) + sp;
                }
        }
    }));
    const ow = W * K, oh = H * K, p = new Float32Array(ow * oh * 4), depth = new Float32Array(ow * oh);
    for (let y = 0; y < oh; y++)
        for (let x = 0; x < ow; x++) {
            const o = (y * ow + x) * 4;
            for (let v = 0; v < SS; v++)
                for (let u = 0; u < SS; u++) {
                    const i = (y * SS + v) * w + x * SS + u;
                    if (z[i] < -1e8)
                        continue;
                    p[o + 3] += 1 / SS / SS;
                    depth[o / 4] += z[i] / SS / SS;
                    for (let k = 0; k < 3; k++)
                        p[o + k] += Math.min(1, C[i * 3 + k]) / SS / SS;
                }
        }
    occlude(p, depth, ow, oh, size, K, light.occlusion);
    return {w : ow, h : oh, p, box};
}

// Darkens pixels that lie deeper than their surroundings.
function occlude(p, depth, w, h, size, K, power) {
    for (const [radius, range] of [[ 2 * K, .05 ], [ 5 * K, .12 ]]) {
        const f = new Float32Array(w * h).fill(1), step = Math.max(1, Math.round(radius / 5));
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const i = y * w + x;
                if (p[i * 4 + 3] < .5)
                    continue;
                const d = depth[i] / p[i * 4 + 3];
                let hit = 0, n = 0;
                for (let v = -radius; v <= radius; v += step)
                    for (let u = -radius; u <= radius; u += step) {
                        if (u * u + v * v > radius * radius)
                            continue;
                        n++;
                        const X = x + u, Y = y + v, j = Y * w + X;
                        if (X < 0 || Y < 0 || X >= w || Y >= h || p[j * 4 + 3] < .5)
                            continue;
                        const e = (depth[j] / p[j * 4 + 3] - d) / size;
                        if (e > .004)
                            hit += Math.max(0, Math.min(1, e / range * 2) - Math.max(0, e / range - 1.5) * .5);
                    }
                f[i] = 1 - power * Math.min(1, hit / n * 1.6);
            }
        for (let i = 0; i < w * h; i++)
            for (let k = 0; k < 3; k++)
                p[i * 4 + k] *= f[i];
    }
}

const LIGHT = {
    ambient : .3,
    key : [ .8, .5, -.65 ],
    keyPower : 1.05,
    fill : [ .1, .5, .85 ],
    fillPower : .2,
    rim : [ .5, -.35, .8 ],
    rimPower : 1.6,
    rimColour : [ .55, .95, .9 ],
    gloss : .1,
    occlusion : .55
};

module.exports = {
    render,
    frameOf,
    LIGHT,
    W,
    H
};
