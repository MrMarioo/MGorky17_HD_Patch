// node view.js out.png WIDTH HEIGHT "model.msh|model.mb,texture.png,yaw,pitch,zoom,x,y,z|..." [COLUMNS] : one cell per entry, normals averaged as in the game, faces seen from behind are left out; FLOOR=1 draws the ground y = 0, GRAY=1 leaves the texture out, GRID=n draws lines every n units, BACK=1 paints faces seen from behind magenta and counts them
const A = require('../../tools/anim_lib.js'), {readPng, writePng} = require('./image.js'),
      {loadMb, weld, cross, dot, unit} = require('./mesh.js');
const [out, width, height, list, columns] = process.argv.slice(2), CW = +width, CH = +height, SS = 2, w = CW * SS,
                                 h = CH * SS, {FLOOR, GRAY, GRID, BACK} = process.env;
const cells = list.split('|').map(x => x.split(',')), COLS = +columns || cells.length,
      ROWS = Math.ceil(cells.length / COLS);
const px = Buffer.alloc(CW * COLS * CH * ROWS * 3), files = new Map();
const once = (f, load) => files.get(f) || files.set(f, load(f)).get(f);

const read = f => {
    if (f.endsWith('.mb'))
        return loadMb(f);
    const P = [], T = [], I = [];
    for (const o of A.load(f)) {
        const base = P.length / 3;
        for (const v of o.verts) {
            P.push(...v.p);
            T.push(...v.uv);
        }
        for (const t of o.faces)
            I.push(...t.map(i => i + base));
    }
    return {P : Float32Array.from(P), T : Float32Array.from(T), I : Uint32Array.from(I)};
};
const load = f => {
    const m = read(f), {P, I} = m, W = weld(P), N = new Float32Array(P.length);
    for (let i = 0; i < I.length; i += 3) {
        const [a, b, c] = [ I[i], I[i + 1], I[i + 2] ].map(v => v * 3);
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
        const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
        for (let e = 0; e < 3; e++) {
            const k = W[I[i + e]] * 3;
            N[k] += x / l;
            N[k + 1] += y / l;
            N[k + 2] += z / l;
        }
    }
    for (let i = 0; i < W.length; i++) {
        const k = W[i] * 3, l = W[i] === i ? Math.hypot(N[k], N[k + 1], N[k + 2]) || 1 : 1;
        N[i * 3] = N[k] / l;
        N[i * 3 + 1] = N[k + 1] / l;
        N[i * 3 + 2] = N[k + 2] / l;
    }
    return {...m, N};
};
const GROUND = {
    P : Float32Array.from([ -60, 0, 60, 60, 0, 60, 60, 0, -60, -60, 0, -60 ]),
    T : new Float32Array(8),
    N : Float32Array.from([ 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0 ]),
    I : Uint32Array.from([ 0, 1, 2, 0, 2, 3 ]),
    ground : true
};
const depth = new Float32Array(w * h), im = new Float32Array(w * h * 3), back = new Uint8Array(w * h);

const draw = (o, t, X, U, F, light, mid, z) => {
    const {P, T, N, I} = o, n = P.length / 3, S = new Float32Array(n * 3), cx = dot(mid, X), cy = dot(mid, U);
    for (let i = 0; i < n; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], q = P[i * 3 + 2];
        S[i * 3] = w / 2 + (x * X[0] + y * X[1] + q * X[2] - cx) * z;
        S[i * 3 + 1] = h / 2 - (x * U[0] + y * U[1] + q * U[2] - cy) * z;
        S[i * 3 + 2] = x * F[0] + y * F[1] + q * F[2];
    }
    for (let i = 0; i < I.length; i += 3) {
        const a = I[i], b = I[i + 1], c = I[i + 2];
        const ax = S[a * 3], ay = S[a * 3 + 1], bx = S[b * 3], by = S[b * 3 + 1], qx = S[c * 3], qy = S[c * 3 + 1];
        const D = (by - qy) * (ax - qx) + (qx - bx) * (ay - qy), away = D > 0;
        if (Math.abs(D) < 1e-9 || (away && !BACK))
            continue;
        const y0 = Math.max(0, Math.ceil(Math.min(ay, by, qy))), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, qy)));
        const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, qx))), x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, qx)));
        for (let yy = y0; yy <= y1; yy++)
            for (let xx = x0; xx <= x1; xx++) {
                const p = ((by - qy) * (xx - qx) + (qx - bx) * (yy - qy)) / D,
                      q = ((qy - ay) * (xx - qx) + (ax - qx) * (yy - qy)) / D, r = 1 - p - q;
                if (p < 0 || q < 0 || r < 0)
                    continue;
                const Z = p * S[a * 3 + 2] + q * S[b * 3 + 2] + r * S[c * 3 + 2], k = yy * w + xx;
                if (Z <= depth[k])
                    continue;
                depth[k] = Z;
                back[k] = away ? 1 : 0;
                const nx = p * N[a * 3] + q * N[b * 3] + r * N[c * 3],
                      ny = p * N[a * 3 + 1] + q * N[b * 3 + 1] + r * N[c * 3 + 1],
                      nz = p * N[a * 3 + 2] + q * N[b * 3 + 2] + r * N[c * 3 + 2];
                const s = .42 + .72 * Math.max(0, (nx * light[0] + ny * light[1] + nz * light[2]) /
                                                      (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1));
                if (o.ground || away || GRAY) {
                    const v = o.ground ? 80 * s : GRAY && !away ? 200 * s : 255;
                    im[k * 3] = v;
                    im[k * 3 + 1] = away && !o.ground ? 0 : v;
                    im[k * 3 + 2] = v;
                    continue;
                }
                const u = (p * T[a * 2] + q * T[b * 2] + r * T[c * 2]) % 1,
                      v = (p * T[a * 2 + 1] + q * T[b * 2 + 1] + r * T[c * 2 + 1]) % 1;
                const tx = (u < 0 ? u + 1 : u) * t.w - .5, ty = (v < 0 ? v + 1 : v) * t.h - .5, ix = Math.floor(tx),
                      iy = Math.floor(ty), fx = tx - ix, fy = ty - iy;
                const r0 = ((iy + t.h) % t.h) * t.w, r1 = ((iy + 1) % t.h) * t.w, c0 = (ix + t.w) % t.w,
                      c1 = (ix + 1) % t.w;
                for (let e = 0; e < 3; e++) {
                    const g = (t.rgb[(r0 + c0) * 3 + e] * (1 - fx) + t.rgb[(r0 + c1) * 3 + e] * fx) * (1 - fy) +
                              (t.rgb[(r1 + c0) * 3 + e] * (1 - fx) + t.rgb[(r1 + c1) * 3 + e] * fx) * fy;
                    im[k * 3 + e] = Math.min(255, 255 * Math.pow(g / 255, .85) * s);
                }
            }
    }
};

cells.forEach(([ model, texture, yaw, pitch, zoom, x, y, z ], cell) => {
    const a = +yaw, e = +pitch, mid = [ +x, +y, +z ], s = +zoom * SS;
    const F = [ Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e) ],
          X = [ Math.cos(a), 0, -Math.sin(a) ], U = cross(F, X),
          light = unit(X.map((v, k) => -.55 * v + .6 * U[k] + .6 * F[k]));
    depth.fill(-1e9);
    im.fill(52);
    back.fill(0);
    const o = once(model, load), t = once(texture, readPng);
    draw(o, t, X, U, F, light, mid, s);
    if (BACK) {
        let seen = 0, behind = 0;
        for (let i = 0; i < w * h; i++) {
            seen += depth[i] > -1e8;
            behind += back[i];
        }
        console.log('kat', yaw, pitch, 'piksele modelu', seen, 'widziane od tylu', behind);
    }
    if (FLOOR)
        draw(GROUND, t, X, U, F, light, mid, s);
    if (GRID) {
        const g = +GRID, c0 = dot(mid, X), c1 = dot(mid, U);
        for (let yy = 0; yy < h; yy++)
            for (let xx = 0; xx < w; xx++) {
                const p = ((xx - w / 2) / s + c0) / g, q = ((h / 2 - yy) / s + c1) / g, k = (yy * w + xx) * 3;
                const on = [ p, q ].filter(v => Math.abs(v - Math.round(v)) * g * s < 1);
                if (on.length)
                    [90, 140, 90].forEach(
                        (v, i) => im[k + i] = im[k + i] * .5 + .5 * (on.some(l => !Math.round(l)) ? i ? 60 : 255 : v));
            }
    }
    const ox = cell % COLS * CW, oy = (cell / COLS | 0) * CH;
    for (let yy = 0; yy < CH; yy++)
        for (let xx = 0; xx < CW; xx++)
            for (let g = 0; g < 3; g++) {
                const k = (yy * SS * w + xx * SS) * 3 + g;
                px[((oy + yy) * CW * COLS + ox + xx) * 3 + g] =
                    (im[k] + im[k + 3] + im[k + w * 3] + im[k + w * 3 + 3]) / 4;
            }
});
writePng(out, CW * COLS, CH * ROWS, px);
