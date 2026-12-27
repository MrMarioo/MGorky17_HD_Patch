'use strict';
const K = 4, SS = 4;

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const step = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
};
const hex = s => [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16));

function ramp(stops, x) {
    if (x <= stops[0][0])
        return stops[0][1];
    for (let i = 1; i < stops.length; i++)
        if (x <= stops[i][0])
            return mix(stops[i - 1][1], stops[i][1], (x - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
    return stops.at(-1)[1];
}

function inside(p, x, y) {
    let r = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
        if (p[i][1] > y !== p[j][1] > y && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0])
            r = !r;
    return r;
}

// Nearest point of the outline: distance and the outward normal of that edge (points listed clockwise on the screen).
function edge(p, x, y) {
    let best = {d : 1e9, nx : 0, ny : 0};
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [ax, ay] = p[j], ex = p[i][0] - ax, ey = p[i][1] - ay, l = Math.hypot(ex, ey) || 1;
        const t = clamp(((x - ax) * ex + (y - ay) * ey) / (l * l), 0, 1);
        const d = Math.hypot(x - ax - t * ex, y - ay - t * ey);
        if (d < best.d)
            best = {d, nx : ey / l, ny : -ex / l};
    }
    return best;
}

// Closed Catmull-Rom curve; a point with a third value stays a corner.
function smooth(p, n = 8) {
    const out = [];
    for (let i = 0; i < p.length; i++) {
        const at = k => p[(k + p.length) % p.length], b = at(i), c = at(i + 1);
        const a = b[2] ? b : at(i - 1), d = c[2] ? c : at(i + 2);
        for (let s = 0; s < n; s++) {
            const t = s / n,
                  f = k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
                                    (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
            out.push([ f(0), f(1) ]);
        }
    }
    return out;
}

// Colour of the original picture at (x, y): a weighted mean of the pixels marked in use, with a kernel stretched
// along the angle dir. Keeps the colours of the old picture and drops its pixel steps.
function fit(im, x, y, dir, along, across, use) {
    const c = Math.cos(dir), s = Math.sin(dir), R = Math.ceil(along * 2.6) + 1, o = [ 0, 0, 0 ];
    let sum = 0;
    for (let v = Math.max(0, Math.floor(y) - R); v <= Math.min(im.h - 1, y + R); v++)
        for (let u = Math.max(0, Math.floor(x) - R); u <= Math.min(im.w - 1, x + R); u++) {
            const k = v * im.w + u;
            if (!im.a[k] || use && !use[k])
                continue;
            const dx = u + .5 - x, dy = v + .5 - y, a = (dx * c + dy * s) / along, b = (dy * c - dx * s) / across;
            const g = Math.exp(-.5 * (a * a + b * b)) + 1e-9;
            sum += g;
            for (let i = 0; i < 3; i++)
                o[i] += im.rgb[k * 3 + i] * g;
        }
    return sum ? o.map(q => q / sum) : fit(im, x, y, dir, along * 1.5, across * 1.5, use);
}

const pick = (im, f) => Uint8Array.from(im.a, (a, k) => a && f(k % im.w + .5, Math.floor(k / im.w) + .5) ? 1 : 0);

// paint(x, y) returns a colour, or null outside the picture. x and y are in pixels of the old picture.
function draw(w, h, paint) {
    const W = w * K, H = h * K, px = Buffer.alloc(W * H * 4), full = [];
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            const o = [ 0, 0, 0 ];
            let n = 0;
            for (let j = 0; j < SS; j++)
                for (let i = 0; i < SS; i++) {
                    const c = paint((x + (i + .5) / SS) / K, (y + (j + .5) / SS) / K);
                    if (!c)
                        continue;
                    n++;
                    for (let k = 0; k < 3; k++)
                        o[k] += clamp(c[k], 0, 255);
                }
            const at = (y * W + x) * 4;
            if (!n)
                continue;
            full.push(at);
            for (let k = 0; k < 3; k++)
                px[at + k] = Math.round(o[2 - k] / n);
            px[at + 3] = Math.round(255 * n / (SS * SS));
        }
    bleed(px, W, H, full);
    return px;
}

// Transparent texels take the colour of the nearest painted ones, or filtering would show a rim.
function bleed(px, W, H, front) {
    const done = new Uint8Array(W * H);
    front.forEach(a => done[a / 4] = 1);
    while (front.length) {
        const next = [];
        for (const a of front) {
            const x = a / 4 % W, y = (a / 4 - x) / W;
            for (const [u, v] of [[ x - 1, y ], [ x + 1, y ], [ x, y - 1 ], [ x, y + 1 ]]) {
                const k = v * W + u;
                if (u < 0 || v < 0 || u >= W || v >= H || done[k])
                    continue;
                done[k] = 1;
                px.copy(px, k * 4, a, a + 3);
                next.push(k * 4);
            }
        }
        front = next;
    }
}

module.exports = {
    K,
    mix,
    clamp,
    step,
    hex,
    ramp,
    inside,
    edge,
    smooth,
    fit,
    pick,
    draw
};
