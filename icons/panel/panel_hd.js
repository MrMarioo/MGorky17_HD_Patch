// node panel_hd.js sheets | build [NAME...] - sharp 3x versions (.hdi) of the interface sprites; between the two steps run ai.sh
// A language version: PACK = its sprite.dat, DIR = the working folder, ONLY = the sprite with the text

'use strict';
const fs = require('fs'), path = require('path');
const SL = require('../../tools/spr_lib.js'), {readPng} = require('../../tools/pngread.js');
const GAME = 'D:/Steam/steamapps/common/Gorky 17', K = 3, PAD = 12, WIDE = 1300, SKIP = /^(fonts|intro|mouse)$/;

// A raw frame starts with its transparent colour and a word that is 0 when that colour is in use.
function raw(b, k) {
    const o = b.readUInt32LE(12 + k * 8), w = b.readUInt16LE(16 + k * 8) & 32767, h = b.readUInt16LE(18 + k * 8);
    const key = b.readUInt16LE(o + 2) ? -1 : b.readUInt16LE(o), rgb = Buffer.alloc(w * h * 3), a = Buffer.alloc(w * h);
    for (let i = 0; i < w * h; i++) {
        const c = b.readUInt16LE(o + 4 + i * 2);
        a[i] = c === key ? 0 : 255;
        rgb.set([ (c >> 11) * 255 / 31, (c >> 5 & 63) * 255 / 63, (c & 31) * 255 / 31 ], i * 3);
    }
    return {w, h, rgb, a};
}

function pack() {
    const fd = fs.openSync(process.env.PACK || `${GAME}/mod/dat/common/sprite.dat`, 'r'), h = Buffer.alloc(4), out = [];
    fs.readSync(fd, h, 0, 4, 0);
    const n = h.readUInt32LE(0), t = Buffer.alloc(n * 128);
    fs.readSync(fd, t, 0, t.length, 32);
    for (let i = 0; i < n; i++) {
        const r = t.subarray(i * 128, i * 128 + 128),
              m = /^([^\\/]+)\.spr$/i.exec(r.toString('latin1', 16).replace(/\0.*$/s, ''));
        if (!m || SKIP.test(m[1]) || (process.env.ONLY && process.env.ONLY !== m[1].toLowerCase()))
            continue;
        const b = Buffer.alloc(r.readUInt32LE(4));
        fs.readSync(fd, b, 0, b.length, r.readUInt32LE(0));
        out.push({name : m[1].toLowerCase(), b, fr : SL.read(b).fr.map((f, k) => f.raw ? raw(b, k) : SL.img(f))});
    }
    return out;
}

// Transparent pixels take the colour of the nearest solid ones, so that nothing foreign bleeds over the edge.
function filled(f) {
    const v = Buffer.from(f.rgb), done = Buffer.from(f.a);
    for (let left = 1, round = 0; left && round < 700; round++) {
        const now = Buffer.from(done);
        left = 0;
        for (let i = 0; i < done.length; i++) {
            if (now[i])
                continue;
            const x = i % f.w, y = (i - x) / f.w, s = [ 0, 0, 0 ];
            let n = 0;
            for (const [a, b] of [[ x - 1, y ], [ x + 1, y ], [ x, y - 1 ], [ x, y + 1 ]]) {
                const j = b * f.w + a;
                if (a < 0 || b < 0 || a >= f.w || b >= f.h || !now[j])
                    continue;
                n++;
                for (let c = 0; c < 3; c++)
                    s[c] += v[j * 3 + c];
            }
            if (!n) {
                left++;
                continue;
            }
            for (let c = 0; c < 3; c++)
                v[i * 3 + c] = s[c] / n;
            done[i] = 255;
        }
        if (!now.some(x => x))
            break;
    }
    return v;
}

function layout(list) {
    const sheets = [];
    let cur = null;
    for (const s of list)
        s.fr.forEach(f => {
            const w = f.w + 2 * PAD, h = f.h + 2 * PAD;
            if (cur && cur.x + w > WIDE) {
                cur.x = 0;
                cur.y += cur.row;
                cur.row = 0;
            }
            if (!cur || cur.y + h > 700)
                sheets.push(cur = {x : 0, y : 0, row : 0, w : 0, h : 0, f : []});
            Object.assign(f, {sheet : sheets.length - 1, x : cur.x + PAD, y : cur.y + PAD});
            cur.f.push(f);
            cur.x += w;
            cur.row = Math.max(cur.row, h);
            cur.w = Math.max(cur.w, cur.x);
            cur.h = Math.max(cur.h, cur.y + h);
        });
    return sheets;
}

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const cubic = x => (x = Math.abs(x)) < 1 ? 1.5 * x ** 3 - 2.5 * x * x + 1
                   : x < 2               ? -.5 * x ** 3 + 2.5 * x * x - 4 * x + 2
                                         : 0;

// get(x, y, c) is read outside the picture too.
function resize(get, w, h, W, H) {
    const line = (n, N) => Array.from({length : N}, (_, i) => {
        const m = (i + .5) * n / N - .5, wide = Math.max(1, n / N), r = [];
        for (let k = Math.ceil(m - 2 * wide); k <= m + 2 * wide; k++)
            r.push([ k, cubic((k - m) / wide) ]);
        const s = r.reduce((a, b) => a + b[1], 0);
        return r.map(([ k, f ]) => [k, f / s]);
    });
    const X = line(w, W), Y = line(h, H), top = Y[0][0][0], rows = Y[H - 1].at(-1)[0] - top + 1;
    const mid = new Float32Array(W * rows * 3), out = new Float32Array(W * H * 3);
    for (let y = 0; y < rows; y++)
        for (let x = 0; x < W; x++)
            for (const [k, f] of X[x])
                for (let c = 0; c < 3; c++)
                    mid[(y * W + x) * 3 + c] += get(k, y + top, c) * f;
    for (let y = 0; y < H; y++)
        for (const [k, f] of Y[y])
            for (let i = 0; i < W * 3; i++)
                out[y * W * 3 + i] += mid[(k - top) * W * 3 + i] * f;
    return out;
}

function sharp(f, rgb, ai, K = 3) {
    const W = f.w * K, H = f.h * K,
          edge = (v, w, h) => (x, y, c) => v[(clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)) * 3 + c];
    const v = resize(edge(rgb, f.w, f.h), f.w, f.h, W, H), n = ai.px.length / ai.w / ai.h;
    const big = resize((x, y, c) => ai.px[((y + f.y * 4) * ai.w + x + f.x * 4) * n + c], f.w * 4, f.h * 4, W, H);
    for (let i = 0; i < v.length; i++)
        v[i] += (big[i] - v[i]) * .85;
    let off = 0;
    for (let r = 0; r < 6; r++) {
        const d = Float32Array.from(rgb);
        for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++)
                for (let c = 0; c < 3; c++)
                    d[((y / K | 0) * f.w + (x / K | 0)) * 3 + c] -= v[(y * W + x) * 3 + c] / (K * K);
        off = d.reduce((a, b) => a + Math.abs(b), 0) / d.length;
        const e = d.map(x => Math.sign(x) * Math.max(0, Math.abs(x) - 2.5)),
              up = resize(edge(e, f.w, f.h), f.w, f.h, W, H);
        for (let i = 0; i < v.length; i++)
            v[i] = clamp(v[i] + up[i], 0, 255);
    }
    return {v, off};
}

function outline(f) {
    const W = f.w * K, H = f.h * K, out = Buffer.alloc(W * H, 255);
    if (!f.a.includes(0))
        return out;
    const R = 5, g = Array.from({length : 2 * R + 1}, (_, i) => Math.exp(-((i - R) ** 2) / (2 * 1.7 ** 2)));
    const s = g.reduce((a, b) => a + b, 0), mid = new Float32Array(W * H);
    const a = (x, y) => f.a[(clamp(y, 0, H - 1) / K | 0) * f.w + (clamp(x, 0, W - 1) / K | 0)] ? 1 : 0;
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
            for (let i = -R; i <= R; i++)
                mid[y * W + x] += a(x + i, y) * g[i + R] / s;
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            let q = 0;
            for (let i = -R; i <= R; i++)
                q += mid[clamp(y + i, 0, H - 1) * W + x] * g[i + R] / s;
            if (x % K === 1 && y % K === 1)
                q = a(x, y) ? Math.max(q, .62) : Math.min(q, .38);
            out[y * W + x] = clamp((q - .5) * 4 + .5, 0, 1) * 255;
        }
    return out;
}

function main() {
    const list = pack(), sheets = layout(list);
    process.chdir(process.env.DIR || __dirname);
    for (const d of ['sheets', 'ai', 'hdi', 'out'])
        fs.mkdirSync(d, {recursive : true});
    if (process.argv[2] === 'sheets')
        sheets.forEach((s, i) => {
            const o = {w : s.w, h : s.h, rgb : Buffer.alloc(s.w * s.h * 3), a : Buffer.alloc(s.w * s.h, 255)};
            for (const f of s.f) {
                const v = filled(f);
                for (let y = -PAD; y < f.h + PAD; y++)
                    for (let x = -PAD; x < f.w + PAD; x++)
                        v.copy(o.rgb, ((f.y + y) * s.w + f.x + x) * 3,
                            (clamp(y, 0, f.h - 1) * f.w + clamp(x, 0, f.w - 1)) * 3,
                            (clamp(y, 0, f.h - 1) * f.w + clamp(x, 0, f.w - 1)) * 3 + 3);
            }
            fs.writeFileSync(`sheets/${i}.png`, SL.png(o));
            console.log(i, `${s.w}x${s.h}`, s.f.length);
        });
    else
        for (const s of list) {
            if (process.argv.length > 3 && !process.argv.includes(s.name))
                continue;
            const one = s.fr.length === 1, head = Buffer.alloc(8), id = Buffer.alloc(32), parts = [ head, id ];
            head.write(one ? 'HDI2' : 'HDI1', 0, 'latin1');
            head.writeUInt32LE(s.fr.length, 4);
            s.b.copy(id, 0, 0, 32);
            if (one) {
                const x = Buffer.alloc(4);
                x.writeUInt32LE(hash(s.b));
                parts.push(x);
            }
            const offs = s.fr.map((f, i) => {
                const {v, off} = sharp(f, filled(f), sheet(f.sheet)), a = outline(f), px = Buffer.alloc(a.length * 4),
                          size = Buffer.alloc(12);
                for (let k = 0; k < a.length; k++) {
                    px[k * 4] = v[k * 3 + 2];
                    px[k * 4 + 1] = v[k * 3 + 1];
                    px[k * 4 + 2] = v[k * 3];
                    px[k * 4 + 3] = a[k];
                }
                [f.w, f.h, K].forEach((x, k) => size.writeUInt32LE(x, k * 4));
                parts.push(size, px);
                if (i < 3)
                    fs.writeFileSync(
                        `out/${s.name}_${i}.png`, SL.png({w : f.w * K, h : f.h * K, rgb : Buffer.from(v), a}));
                return off;
            });
            fs.writeFileSync(`hdi/${s.name}.hdi`, Buffer.concat(parts));
            console.log(s.name, s.fr.length, 'mean difference after shrinking', Math.max(...offs).toFixed(2));
        }
}

function sheet(i) {
    sheet.c ??= {};
    return sheet.c[i] ??= readPng(`ai/${i}.png`);
}

// The same as hd_hash in src/hdicon.h.
function hash(d) {
    const w = d.readUInt16LE(16), h = d.readUInt16LE(18);
    let o = d.readUInt32LE(12), x = 2166136261;
    for (let y = 0; y < h; y++) {
        const n = w & 0x8000 ? w & 0x7FFF : d.readUInt16LE(o);
        for (let i = 0; i < n; i++, o += 2)
            x = Math.imul(x ^ d.readUInt16LE(o), 16777619) >>> 0;
    }
    return x || 1;
}

if (require.main === module)
    main();
module.exports = {
    sharp,
    PAD
};
