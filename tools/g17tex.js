// Gorky 17 texture tool: PNG <-> .3df (3Dfx 3DF v1.1), archive (.dat) read/patch/rebuild.
// Usage:
//   node g17tex.js selftest <orig.3df>                 round-trip check (decode -> encode p8)
//   node g17tex.js build <other.dat> <pngDir> <out.dat> [--hue] [--only name1,name2]
//       encodes every <pngDir>/<name>.png as gfx_3d\textures\<name>.3df (p8 + full mip chain)
//       and writes a rebuilt archive. --hue shifts hue (visible pipeline test).
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');

// ---------- PNG ----------
function readPng(file) {
    const b = fs.readFileSync(file);
    let p = 8, w, h, ct, bd, idat = [], plte = null;
    while (p < b.length) {
        const len = b.readUInt32BE(p), type = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + len);
        if (type === 'IHDR') {
            w = d.readUInt32BE(0);
            h = d.readUInt32BE(4);
            bd = d[8];
            ct = d[9];
            if (d[12])
                throw new Error('interlaced png');
        } else if (type === 'PLTE')
            plte = d;
        else if (type === 'IDAT')
            idat.push(d);
        else if (type === 'IEND')
            break;
        p += 12 + len;
    }
    if (bd !== 8)
        throw new Error(`${file}: bit depth ${bd}`);
    const ch = {0 : 1, 2 : 3, 3 : 1, 4 : 2, 6 : 4}[ct];
    const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * ch, out = Buffer.alloc(w * h * ch);
    for (let y = 0; y < h; y++) {
        const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
        for (let x = 0; x < stride; x++) {
            const a = x >= ch ? out[y * stride + x - ch] : 0, up = y ? out[(y - 1) * stride + x] : 0,
                  c = (x >= ch && y) ? out[(y - 1) * stride + x - ch] : 0;
            let v = src[x];
            if (f === 1)
                v += a;
            else if (f === 2)
                v += up;
            else if (f === 3)
                v += (a + up) >> 1;
            else if (f === 4) {
                const pp = a + up - c, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c);
                v += (pa <= pb && pa <= pc) ? a : pb <= pc ? up : c;
            }
            out[y * stride + x] = v & 255;
        }
    }
    const rgb = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h; i++) {
        if (ct === 2 || ct === 6) {
            rgb[i * 3] = out[i * ch];
            rgb[i * 3 + 1] = out[i * ch + 1];
            rgb[i * 3 + 2] = out[i * ch + 2];
        } else if (ct === 3) {
            const k = out[i];
            rgb[i * 3] = plte[k * 3];
            rgb[i * 3 + 1] = plte[k * 3 + 1];
            rgb[i * 3 + 2] = plte[k * 3 + 2];
        } else {
            const g = out[i * ch];
            rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = g;
        }
    }
    return {w, h, rgb};
}

// ---------- 3DF ----------
function parse3df(b) {
    let p = 0;
    const lines = [];
    for (let i = 0; i < 4; i++) {
        let s = '';
        while (b[p] !== 10)
            s += String.fromCharCode(b[p++]);
        p++;
        lines.push(s.replace(/\r$/, ''));
    }
    const fmt = lines[1].trim(), lod = lines[2].split(':')[1].trim().split(/\s+/).map(Number),
          asp = lines[3].split(':')[1].trim().split(/\s+/).map(Number);
    return {headerEnd : p, lines, fmt, lodSmall : lod[0], lodLarge : lod[1], asp};
}

function levelDims(large, small, asp) {
    const dims = [];
    for (let L = large; L >= small; L >>= 1) {
        let w = L, h = L;
        if (asp[0] > asp[1])
            h = Math.max(1, L * asp[1] / asp[0]);
        else if (asp[1] > asp[0])
            w = Math.max(1, L * asp[0] / asp[1]);
        dims.push([ w, h ]);
    }
    return dims;
}

const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v;

function decode3df(b) {
    const H = parse3df(b);
    let p = H.headerEnd;
    const [w, h] = levelDims(H.lodLarge, H.lodSmall, H.asp)[0], rgb = Buffer.alloc(w * h * 3);
    if (H.fmt === 'p8') {
        const pal = [];
        for (let i = 0; i < 256; i++) {
            pal.push([ b[p + 1], b[p + 2], b[p + 3] ]);
            p += 4;
        }
        for (let i = 0; i < w * h; i++) {
            const c = pal[b[p + i]];
            rgb.set(c, i * 3);
        }
    } else if (H.fmt === 'yiq') {
        const Y = [], I = [], Q = [];
        for (let i = 0; i < 16; i++) {
            Y.push(b.readUInt16BE(p) & 255);
            p += 2;
        }
        for (const T of [I, Q])
            for (let i = 0; i < 4; i++) {
                const e = [];
                for (let k = 0; k < 3; k++) {
                    e.push(b.readInt16BE(p));
                    p += 2;
                }
                T.push(e);
            }
        for (let i = 0; i < w * h; i++) {
            const t = b[p + i];
            for (let k = 0; k < 3; k++)
                rgb[i * 3 + k] = clamp(Y[t >> 4] + I[(t >> 2) & 3][k] + Q[t & 3][k]);
        }
    } else if (H.fmt === 'argb4444') {
        for (let i = 0; i < w * h; i++) {
            const v = b.readUInt16BE(p + i * 2);
            rgb[i * 3] = ((v >> 8) & 15) * 17;
            rgb[i * 3 + 1] = ((v >> 4) & 15) * 17;
            rgb[i * 3 + 2] = (v & 15) * 17;
        }
    } else
        throw new Error('format ' + H.fmt);
    return {w, h, rgb, H};
}

// Median cut + k-means refinement -> 256-colour palette
function quantize(rgb, n) {
    const N = rgb.length / 3, uniq = new Map();
    for (let i = 0; i < N; i++) {
        const k = (rgb[i * 3] << 16) | (rgb[i * 3 + 1] << 8) | rgb[i * 3 + 2];
        uniq.set(k, (uniq.get(k) || 0) + 1);
    }
    if (uniq.size <= n)
        return [...uniq.keys() ].map(k => [k >> 16, (k >> 8) & 255, k & 255]);
    const cols = [...uniq.entries() ].map(([ k, c ]) => [k >> 16, (k >> 8) & 255, k & 255, c]);
    let boxes = [ cols ];
    while (boxes.length < n) {
        let bi = -1, best = -1, axis = 0;
        boxes.forEach((bx, i) => {
            if (bx.length < 2)
                return;
            for (let a = 0; a < 3; a++) {
                let lo = 255, hi = 0;
                for (const c of bx) {
                    if (c[a] < lo)
                        lo = c[a];
                    if (c[a] > hi)
                        hi = c[a];
                }
                const s = (hi - lo) * Math.log2(bx.length + 1);
                if (s > best) {
                    best = s;
                    bi = i;
                    axis = a;
                }
            }
        });
        if (bi < 0)
            break;
        const bx = boxes[bi].sort((x, y) => x[axis] - y[axis]);
        let tot = 0;
        for (const c of bx)
            tot += c[3];
        let acc = 0, cut = 1;
        for (let i = 0; i < bx.length - 1; i++) {
            acc += bx[i][3];
            if (acc >= tot / 2) {
                cut = i + 1;
                break;
            }
        }
        boxes.splice(bi, 1, bx.slice(0, cut), bx.slice(cut));
    }
    let pal = boxes.map(bx => {
        let r = 0, g = 0, b = 0, t = 0;
        for (const c of bx) {
            r += c[0] * c[3];
            g += c[1] * c[3];
            b += c[2] * c[3];
            t += c[3];
        }
        return [ r / t, g / t, b / t ];
    });
    for (let it = 0; it < 6; it++) {
        const acc = pal.map(() => [0, 0, 0, 0]);
        for (const c of cols) {
            const j = nearest(pal, c);
            const a = acc[j];
            a[0] += c[0] * c[3];
            a[1] += c[1] * c[3];
            a[2] += c[2] * c[3];
            a[3] += c[3];
        }
        pal =
            pal.map((p, j) => acc[j][3] ? [ acc[j][0] / acc[j][3], acc[j][1] / acc[j][3], acc[j][2] / acc[j][3] ] : p);
    }
    return pal.map(p => p.map(v => Math.round(v)));
}

function nearest(pal, c) {
    let bj = 0, bd = 1e9;
    for (let j = 0; j < pal.length; j++) {
        const p = pal[j], dr = p[0] - c[0], dg = p[1] - c[1], db = p[2] - c[2],
              d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
        if (d < bd) {
            bd = d;
            bj = j;
        }
    }
    return bj;
}

function boxDown(rgb, w, h, nw, nh) {
    const out = Buffer.alloc(nw * nh * 3), fx = w / nw, fy = h / nh;
    for (let y = 0; y < nh; y++)
        for (let x = 0; x < nw; x++)
            for (let k = 0; k < 3; k++) {
                let s = 0;
                for (let yy = 0; yy < fy; yy++)
                    for (let xx = 0; xx < fx; xx++)
                        s += rgb[((y * fy + yy) * w + x * fx + xx) * 3 + k];
                out[(y * nw + x) * 3 + k] = Math.round(s / (fx * fy));
            }
    return out;
}

// Encode as p8 with the same lod range / aspect as the original header (dims must match original level 0 unless allowResize)
function encodeP8(img, origH) {
    const large = Math.max(img.w, img.h), aspW = img.w >= img.h ? img.w / img.h : 1,
          aspH = img.h > img.w ? img.h / img.w : 1;
    const nl = '\n';
    const header = `3df v1.1${nl}p8${nl}lod range: ${origH.lodSmall} ${large}${nl}aspect ratio: ${aspW} ${aspH}${nl}`;
    const pal = quantize(img.rgb, 256);
    while (pal.length < 256)
        pal.push([ 0, 0, 0 ]);
    const palBuf = Buffer.alloc(1024);
    pal.forEach((c, i) => {
        palBuf[i * 4 + 1] = c[0];
        palBuf[i * 4 + 2] = c[1];
        palBuf[i * 4 + 3] = c[2];
    });
    const cache = new Map(), idx = c => {
        const k = (c[0] << 16) | (c[1] << 8) | c[2];
        let v = cache.get(k);
        if (v === undefined) {
            v = nearest(pal, c);
            cache.set(k, v);
        }
        return v;
    };
    const levels = [];
    for (const [w, h] of levelDims(large, origH.lodSmall, [ aspW, aspH ])) {
        const src = (w === img.w && h === img.h) ? img.rgb : boxDown(img.rgb, img.w, img.h, w, h),
              lv = Buffer.alloc(w * h);
        for (let i = 0; i < w * h; i++)
            lv[i] = idx([ src[i * 3], src[i * 3 + 1], src[i * 3 + 2] ]);
        levels.push(lv);
    }
    return Buffer.concat([ Buffer.from(header, 'latin1'), palBuf, ...levels ]);
}

function hueShift(rgb) { // rotate channels R->G->B: unmistakable in game
    const o = Buffer.alloc(rgb.length);
    for (let i = 0; i < rgb.length; i += 3) {
        o[i] = rgb[i + 2];
        o[i + 1] = rgb[i];
        o[i + 2] = rgb[i + 1];
    }
    return o;
}

// ---------- archive ----------
function readDat(file) {
    const d = fs.readFileSync(file), n = d.readUInt32LE(0), entries = [];
    for (let i = 0; i < n; i++) {
        const o = 0x20 + i * 0x80;
        entries.push({
            rec : Buffer.from(d.subarray(o, o + 0x80)),
            off : d.readUInt32LE(o),
            size : d.readUInt32LE(o + 4),
            name : d.subarray(o + 16, o + 0x80).toString('latin1').split('\0')[0]
        });
    }
    return {d, n, head : Buffer.from(d.subarray(0, 0x20)), entries};
}

function writeDat(arc, replace, out) {
    // keep original order and records (timestamps etc.), re-lay data contiguously, 32-byte aligned like the original
    const tableEnd = 0x20 + arc.n * 0x80, parts = [], A = 32;
    let pos = tableEnd;
    const table = Buffer.alloc(arc.n * 0x80);
    arc.entries.forEach((e, i) => {
        const data = replace.get(i) || arc.d.subarray(e.off, e.off + e.size);
        // original packer: first entry right after the table, then always jump to the NEXT multiple of 32 (1..32 bytes)
        const pad = i === 0 ? 0 : A - pos % A;
        if (pad) {
            parts.push(Buffer.alloc(pad));
            pos += pad;
        }
        const rec = Buffer.from(e.rec);
        rec.writeUInt32LE(pos, 0);
        rec.writeUInt32LE(data.length, 4);
        rec.copy(table, i * 0x80);
        parts.push(data);
        pos += data.length;
    });
    fs.writeFileSync(out, Buffer.concat([ arc.head, table, ...parts ]));
    return pos;
}

// ---------- commands ----------
const [cmd, ...a] = process.argv.slice(2);
if (cmd === 'selftest') {
    const orig = fs.readFileSync(a[0]), dec = decode3df(orig), enc = encodeP8(dec, dec.H), back = decode3df(enc);
    console.log('format', dec.H.fmt, `${dec.w}x${dec.h}`, 'size orig', orig.length, 'enc', enc.length,
        'level0 identical', back.rgb.equals(dec.rgb));
    if (dec.H.fmt === 'p8' && (orig.length !== enc.length || !back.rgb.equals(dec.rgb)))
        process.exit(1);
} else if (cmd === 'build') {
    const [datIn, pngDir, out] = a, hi_ = a.indexOf('--hue-names'),
                          hueNames = hi_ >= 0 ? new Set(a[hi_ + 1].split(',')) : null, hue = a.includes('--hue'),
                          max = a.includes('--max')      ? +a[a.indexOf('--max') + 1]
                                : a.includes('--max512') ? 512
                                                         : 256,
                          oi = a.indexOf('--only'), only = oi >= 0 ? new Set(a[oi + 1].split(',')) : null;
    const ci = a.indexOf('--cache'), cacheDir = ci >= 0 ? a[ci + 1] : path.join(path.dirname(out), '.cache3df');
    fs.mkdirSync(cacheDir, {recursive : true});
    const crypto = require('crypto');
    let hits = 0;
    const arc = readDat(datIn), byName = new Map(arc.entries.map((e, i) => [e.name.toLowerCase(), i])),
          replace = new Map(), report = [];
    for (const f of fs.readdirSync(pngDir).filter(f => f.toLowerCase().endsWith('.png'))) {
        const base = f.slice(0, -4).toLowerCase();
        if (only && !only.has(base))
            continue;
        const i = byName.get(`gfx_3d\\textures\\${base}.3df`);
        if (i === undefined) {
            report.push(`SKIP ${f}: brak w archiwum`);
            continue;
        }
        const e = arc.entries[i], origBuf = arc.d.subarray(e.off, e.off + e.size), H = parse3df(origBuf),
              [ ow, oh ] = levelDims(H.lodLarge, H.lodSmall, H.asp)[0];
        const pngBuf = fs.readFileSync(path.join(pngDir, f)), hueOn = hue || (hueNames && hueNames.has(base));
        const key = crypto.createHash('sha1')
                        .update(pngBuf)
                        .update(origBuf)
                        .update(hueOn ? 'h' : '-')
                        .update(String(max))
                        .digest('hex'),
              cf = path.join(cacheDir, key + '.3df');
        if (fs.existsSync(cf)) {
            const enc = fs.readFileSync(cf);
            replace.set(i, enc);
            hits++;
            report.push(`OK   ${base}.3df (z pamieci) ${e.size}->${enc.length}`);
            continue;
        }
        const img = readPng(path.join(pngDir, f));
        if (Math.max(img.w, img.h) > max || (img.w & (img.w - 1)) || (img.h & (img.h - 1)) ||
            img.w / img.h !== ow / oh) {
            report.push(`SKIP ${f}: zly rozmiar ${img.w}x${img.h} (oryg. ${ow}x${oh})`);
            continue;
        }
        if (hue || (hueNames && hueNames.has(base)))
            img.rgb = hueShift(img.rgb);
        const enc = encodeP8(img, H);
        replace.set(i, enc);
        fs.writeFileSync(cf, enc);
        report.push(`OK   ${base}.3df ${H.fmt}->p8 ${ow}x${oh}->${img.w}x${img.h} ${e.size}->${enc.length}`);
    }
    // --raw <dir>: any other files, e.g. <dir>\gfx_3d\sfinks.msh replaces archive entry gfx_3d\sfinks.msh
    const ri = a.indexOf('--raw');
    if (ri >= 0) {
        const root = a[ri + 1];
        const walk = d => fs.readdirSync(d, {
                                withFileTypes : true
                            }).flatMap(x => x.isDirectory() ? walk(path.join(d, x.name)) : [ path.join(d, x.name) ]);
        for (const f of walk(root)) {
            const name = path.relative(root, f).split(path.sep).join('\\').toLowerCase(), i = byName.get(name);
            if (i === undefined) {
                report.push(`SKIP ${name}: brak w archiwum`);
                continue;
            }
            const data = fs.readFileSync(f);
            replace.set(i, data);
            report.push(`OK   ${name} ${arc.entries[i].size}->${data.length}`);
        }
    }
    const size = writeDat(arc, replace, out);
    // verify: re-read and decode every replaced entry
    const chk = readDat(out);
    let bad = 0;
    for (const i of replace.keys()) {
        const e = chk.entries[i];
        if (!chk.d.subarray(e.off, e.off + e.size).equals(replace.get(i)))
            bad++;
    }
    for (let i = 0; i < arc.n; i++)
        if (!replace.has(i)) {
            const e0 = arc.entries[i], e1 = chk.entries[i];
            if (!arc.d.subarray(e0.off, e0.off + e0.size).equals(chk.d.subarray(e1.off, e1.off + e1.size)))
                bad++;
        }
    console.log(report.join('\n'));
    console.log(
        `zapisano ${out}: ${size} B, podmienione ${replace.size} (z pamieci ${hits}), bledy weryfikacji ${bad}`);
    if (bad)
        process.exit(1);
} else {
    console.log('commands: selftest, build');
}
