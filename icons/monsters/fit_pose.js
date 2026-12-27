// node fit_pose.js ICON : finds the animation frame and camera of the old 92x85 icon by matching the original model to it.
// Writes poses/ICON.json when better than the one there (FORCE=1 always). WIDE=1 searches more angles, COL = colour weight.
// Score = silhouette overlap + 0.4 * colour correlation inside it.
'use strict';
const fs = require('fs'), S = require('./scene.js');
const icon = process.argv[2], W = 92, H = 85;
const img = S.SL.img(S.SL.read(fs.readFileSync(`${S.ROOT}icons/orig/icons__${icon}.spr`)).fr[0]);
const parts = S.load(icon, 'old', 128);

function boxOf(mask, w, h) {
    const b = [ w, h, 0, 0 ];
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
            if (mask[y * w + x]) {
                b[0] = Math.min(b[0], x);
                b[1] = Math.min(b[1], y);
                b[2] = Math.max(b[2], x + 1);
                b[3] = Math.max(b[3], y + 1);
            }
    return b;
}

function level(k) {
    const w = Math.ceil(W / k), h = Math.ceil(H / k), n = w * h, mask = new Uint8Array(n),
          rgb = new Float32Array(n * 3);
    const cnt = new Float32Array(n);
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            const i = y * W + x, j = Math.floor(y / k) * w + Math.floor(x / k);
            if (!img.a[i])
                continue;
            cnt[j]++;
            for (let c = 0; c < 3; c++)
                rgb[j * 3 + c] += img.rgb[i * 3 + c];
        }
    for (let j = 0; j < n; j++)
        if (cnt[j] >= k * k / 2) {
            mask[j] = 1;
            for (let c = 0; c < 3; c++)
                rgb[j * 3 + c] /= cnt[j];
        }
    return {
        k,
        w,
        h,
        mask,
        rgb,
        box : boxOf(mask, w, h),
        z : new Float32Array(n),
        id : new Int32Array(n),
        out : new Float32Array(n * 3)
    };
}

const COL = +(process.env.COL || .4);
const flat = parts.map(m => m.objects.map(q => ({
    faces : Int32Array.from(q.o.faces.flat()),
    uv : Float32Array.from(q.o.verts.flatMap(v => v.uv)),
    t : q.t
})));
const posed = new Map();

function points(frames) {
    const key = frames.join();
    let p = posed.get(key);
    if (!p) {
        p = parts.map((m, i) => S.pose(m, frames[i]).map(v => Float32Array.from(v.flat())));
        if (posed.size > 400)
            posed.clear();
        posed.set(key, p);
    }
    return p;
}

function project(P, cam) {
    const {F, R, U} = S.camera(cam), b = [ 1e9, 1e9, -1e9, -1e9 ];
    let size = 0, c = [ 0, 0, 0 ], n = 0;
    if (cam.persp) {
        const lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ];
        for (const m of P)
            for (const v of m)
                for (let i = 0; i < v.length; i++) {
                    lo[i % 3] = Math.min(lo[i % 3], v[i]);
                    hi[i % 3] = Math.max(hi[i % 3], v[i]);
                }
        c = lo.map((v, i) => (v + hi[i]) / 2);
        size = Math.hypot(...lo.map((v, i) => hi[i] - v));
    }
    const Q = P.map(m => m.map(v => {
        const q = new Float32Array(v.length);
        for (let i = 0; i < v.length; i += 3) {
            let x = 0, y = 0, z = 0;
            for (let k = 0; k < 3; k++) {
                const a = v[i + k] - c[k];
                x += a * R[k];
                y += a * U[k];
                z += a * F[k];
            }
            if (cam.persp) {
                const g = 1 / (1 - z / size * cam.persp);
                x *= g;
                y *= g;
            }
            q[i] = x;
            q[i + 1] = -y;
            q[i + 2] = z;
            b[0] = Math.min(b[0], x);
            b[1] = Math.min(b[1], -y);
            b[2] = Math.max(b[2], x);
            b[3] = Math.max(b[3], -y);
        }
        return q;
    }));
    return {Q, b};
}

function draw(Q, L, s, ox, oy, colour) {
    const {w, h, z, out, id} = L;
    z.fill(-1e9);
    id.fill(0);
    Q.forEach((m, mi) => m.forEach((v, oi) => {
        const {faces, uv, t} = flat[mi][oi];
        for (let f = 0; f < faces.length; f += 3) {
            const a = faces[f], b = faces[f + 1], c = faces[f + 2];
            const ax = v[a * 3] * s + ox, ay = v[a * 3 + 1] * s + oy, bx = v[b * 3] * s + ox,
                  by = v[b * 3 + 1] * s + oy, cx = v[c * 3] * s + ox, cy = v[c * 3 + 1] * s + oy,
                  D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
            if (Math.abs(D) < 1e-9)
                continue;
            const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5)),
                  y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy) - .5)),
                  x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)),
                  x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) - .5));
            for (let y = y0; y <= y1; y++)
                for (let x = x0; x <= x1; x++) {
                    const px = x + .5, py = y + .5, p = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / D,
                          q = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / D, r = 1 - p - q;
                    if (p < 0 || q < 0 || r < 0)
                        continue;
                    const i = y * w + x, d = p * v[a * 3 + 2] + q * v[b * 3 + 2] + r * v[c * 3 + 2];
                    if (d <= z[i])
                        continue;
                    z[i] = d;
                    id[i] = 1;
                    if (!colour)
                        continue;
                    const tu = p * uv[a * 2] + q * uv[b * 2] + r * uv[c * 2],
                          tv = p * uv[a * 2 + 1] + q * uv[b * 2 + 1] + r * uv[c * 2 + 1],
                          tx = Math.min(t.w - 1, Math.max(0, Math.floor(tu * t.w))),
                          ty = Math.min(t.h - 1, Math.max(0, Math.floor(tv * t.h))), o = (ty * t.w + tx) * 3;
                    out[i * 3] = t.rgb[o];
                    out[i * 3 + 1] = t.rgb[o + 1];
                    out[i * 3 + 2] = t.rgb[o + 2];
                }
        }
    }));
}

function overlap(L) {
    let both = 0, any = 0;
    for (let i = 0; i < L.mask.length; i++) {
        both += L.mask[i] & L.id[i];
        any += L.mask[i] | L.id[i];
    }
    return both / any;
}

function colourMatch(L) {
    let n = 0, sum = 0;
    const st = new Float64Array(15);
    for (let i = 0; i < L.mask.length; i++) {
        if (!L.mask[i] || !L.id[i])
            continue;
        n++;
        for (let c = 0; c < 3; c++) {
            const a = L.rgb[i * 3 + c], b = L.out[i * 3 + c];
            st[c * 5] += a;
            st[c * 5 + 1] += b;
            st[c * 5 + 2] += a * a;
            st[c * 5 + 3] += b * b;
            st[c * 5 + 4] += a * b;
        }
    }
    if (n < 20)
        return 0;
    for (let c = 0; c < 3; c++) {
        const [a, b, aa, bb, ab] = st.subarray(c * 5, c * 5 + 5);
        sum += (ab - a * b / n) / Math.sqrt((aa - a * a / n) * (bb - b * b / n) + 1e-6);
    }
    return sum / 3;
}

// fits the projected bounds to the icon bounds; returns null when the proportions differ too much
function place(b, L, tolerance) {
    const [x0, y0, x1, y1] = L.box, kx = (x1 - x0) / (b[2] - b[0]), ky = (y1 - y0) / (b[3] - b[1]);
    if (tolerance && Math.max(kx / ky, ky / kx) > tolerance)
        return null;
    const s = Math.sqrt(kx * ky);
    return {s, ox : (x0 + x1) / 2 - (b[0] + b[2]) / 2 * s, oy : (y0 + y1) / 2 - (b[1] + b[3]) / 2 * s};
}

function evaluate(c, L) {
    const {Q, b} = project(points(c.frames), c), g = place(b, L, 0);
    const s = g.s * (c.zoom || 1), mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2;
    const ox = g.ox + mx * (g.s - s) + (c.dx || 0) / L.k, oy = g.oy + my * (g.s - s) + (c.dy || 0) / L.k;
    draw(Q, L, s, ox, oy, true);
    const iou = overlap(L), col = colourMatch(L);
    return {score : iou + COL * col, iou, col, s : s * L.k, ox : ox * L.k, oy : oy * L.k};
}

function frameSets() {
    if (parts.length === 1) {
        const f = [ [ -1 ] ];
        for (let i = 0; i < parts[0].bfr.n; i += 3)
            f.push([ i ]);
        return f;
    }
    const cl = parts.map(p => S.clips(p.name)), sets = [ parts.map(() => -1) ];
    for (const c of cl[0]) {
        const others = cl.slice(1).map(l => l.find(q => q.name.replace(/pilot|strzelec/, '') === c.name));
        const all = [ c, ...others.map((o, i) => o || cl[i + 1].find(q => /^oddychanie/.test(q.name))) ];
        for (let k = 0; k <= c.to - c.from; k += 4)
            sets.push(all.map(o => o.from + k % (o.to - o.from + 1)));
    }
    return sets;
}

const wide = process.env.WIDE;
const PITCH = wide ? [ -.5, -.25, 0, .15, .3, .5, .75 ] : [ -.15, .1, .35, .6 ], SEEDS = wide ? 90 : 30;
const coarse = level(3), fine = level(1), found = [];
for (const frames of frameSets())
    for (let y = 0; y < 24; y++)
        for (const pitch of PITCH) {
            const c = {frames, yaw : y * Math.PI / 12, pitch}, {Q, b} = project(points(frames), c),
                  g = place(b, coarse, wide ? 1.6 : 1.35);
            if (!g)
                continue;
            draw(Q, coarse, g.s, g.ox, g.oy, true);
            const v = overlap(coarse) + COL * colourMatch(coarse);
            found.push({...c, v});
        }
found.sort((a, b) => b.v - a.v);
const seeds = [];
for (const c of found) {
    if (seeds.length >= SEEDS)
        break;
    const near = q => Math.abs(q.frames[0] - c.frames[0]) < 12 && Math.abs(Math.sin((q.yaw - c.yaw) / 2)) < .2;
    if (!seeds.some(near))
        seeds.push(c);
}

const clipOf = parts.map(p => S.clips(p.name));

// The frames stay inside the clips they started in, so that several models keep moving together.
function refine(c0, L, rounds) {
    const range =
        parts.map((m, i) => clipOf[i].find(c => c0.frames[i] >= c.from && c0.frames[i] <= c.to) || {from : 0, to : 0});
    let best = {roll : 0, persp : .25, zoom : 1, dx : 0, dy : 0, ...c0}, r = evaluate(best, L);
    const step = {yaw : .13, pitch : .12, roll : .05, persp : .2, zoom : .04, dx : 1.5, dy : 1.5, frame : 3};
    for (let k = 0; k < rounds; k++) {
        for (let more = true, turn = 0; more && turn < 12; turn++) {
            more = false;
            for (const key of Object.keys(step))
                for (const sign of [1, -1]) {
                    const c = {...best};
                    if (key === 'frame') {
                        if (best.frames[0] < 0)
                            continue;
                        c.frames =
                            best.frames.map((f, i) => Math.max(range[i].from,
                                                Math.min(range[i].to, f + sign * Math.max(1, Math.round(step.frame)))));
                    } else
                        c[key] = best[key] + sign * step[key];
                    if (c.persp < 0 || c.persp > 1.2)
                        continue;
                    const q = evaluate(c, L);
                    if (q.score > r.score + 1e-5) {
                        best = c;
                        r = q;
                        more = true;
                    }
                }
        }
        for (const key in step)
            step[key] /= 2;
    }
    return {...best, ...r};
}

const mid = level(2);
const results =
    seeds.map(c => refine(c, mid, 3)).sort((a, b) => b.score - a.score).slice(0, 10).map(c => refine(c, fine, 5));
results.sort((a, b) => b.score - a.score);
const best = results[0];
const clip =
    best.frames[0] < 0
        ? 'rest pose'
        : (S.clips(parts[0].name).find(c => best.frames[0] >= c.from && best.frames[0] <= c.to) || {name : '?'}).name;
fs.mkdirSync(__dirname + '/poses', {recursive : true});
const file = `${__dirname}/poses/${icon}.json`, full = q => q.iou + .4 * q.col;
if (!fs.existsSync(file) || process.env.FORCE || full(best) > full(JSON.parse(fs.readFileSync(file, 'utf8'))))
    fs.writeFileSync(file, JSON.stringify({
        icon,
        clip,
        ...best,
        second : {frames : results[1].frames, yaw : results[1].yaw, score : results[1].score}
    },
                               null, 1));
console.log(icon.padEnd(18), 'overlap', best.iou.toFixed(3), 'colour', best.col.toFixed(2), 'frame', best.frames.join(),
    clip, 'yaw', (best.yaw * 180 / Math.PI).toFixed(0), 'pitch', (best.pitch * 180 / Math.PI).toFixed(0), 'second',
    results[1].score.toFixed(3), 'of', best.score.toFixed(3));
