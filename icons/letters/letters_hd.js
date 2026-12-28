// node letters_hd.js sheet | build - 1024x1024 versions of the menu letters (3d_*.3df, 256x256); between the two steps run ../panel/ai.sh
// The letters of a language version: PACK = its other.dat, PAGE = 4_fr and so on, DIR = the working folder
'use strict';
const fs = require('fs'), path = require('path');
const SL = require('../../tools/spr_lib.js'), {readPng} = require('../../tools/pngread.js'),
      {sharp, PAD} = require('../panel/panel_hd.js');
const src = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8');
const T = new Function('require', src.slice(0, src.indexOf('// ---------- commands')).replace('\'use strict\';', '') +
                                      ';return {decode3df,encodeP8,parse3df};')(require);
const DAT = path.resolve(process.env.PACK || __dirname + '/../../game_tests/languages/polish/dat/common/other.dat'),
      K = 4, COLS = 4, CELL = 256 + 2 * PAD;
const PAGES = process.env.PAGE ? `menug?_${process.env.PAGE}|msg_${process.env.PAGE}`
                               : 'hp_1|hp_1g|menug?_1|menug?_1_1|menug?_2_pl|msg_1|msg_2_pl';
const NAME = new RegExp(`^gfx_3d\\\\textures\\\\(3d_(?:${PAGES}))\\.3df$`, 'i');
process.chdir(process.env.DIR || __dirname);

function load() {
    const fd = fs.openSync(DAT, 'r'), h = Buffer.alloc(4), out = [];
    fs.readSync(fd, h, 0, 4, 0);
    const n = h.readUInt32LE(0), t = Buffer.alloc(n * 128);
    fs.readSync(fd, t, 0, t.length, 32);
    for (let i = 0; i < n; i++) {
        const r = t.subarray(i * 128, i * 128 + 128), m = NAME.exec(r.toString('latin1', 16).replace(/\0.*$/s, ''));
        if (!m)
            continue;
        const b = Buffer.alloc(r.readUInt32LE(4));
        fs.readSync(fd, b, 0, b.length, r.readUInt32LE(0));
        const p = T.decode3df(b), clear = p.H.fmt === 'argb4444';
        out.push({name : m[1].toLowerCase(), w : 256, h : 256, rgb : p.rgb, H : p.H, clear});
        if (clear) {
            const a = Buffer.alloc(p.rgb.length);
            for (let k = 0; k < 256 * 256; k++)
                a.fill((b.readUInt16BE(p.H.headerEnd + k * 2) >> 12) * 17, k * 3, k * 3 + 3);
            out.push({name : null, w : 256, h : 256, rgb : a});
        }
    }
    out.forEach((f, i) => {
        f.x = i % COLS * CELL + PAD;
        f.y = (i / COLS | 0) * CELL + PAD;
    });
    return out;
}

// argb4444 with all mipmaps; the ordered pattern hides the 16 steps.
function encode4444(H, rgb, a) {
    const D = [ 0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5 ].map(v => (v + .5) / 16 - .5), out = [];
    out.push(Buffer.from('3df v1.1\nargb4444\nlod range: 1 1024\naspect ratio: 1 1\n', 'latin1'));
    let w = 1024, v = new Float32Array(w * w * 4);
    for (let i = 0; i < w * w; i++)
        for (let c = 0; c < 4; c++)
            v[i * 4 + c] = c < 3 ? rgb[i * 3 + c] : a[i * 3];
    for (;;) {
        const b = Buffer.alloc(w * w * 2);
        for (let i = 0; i < w * w; i++) {
            const q = c =>
                Math.min(15, Math.max(0, Math.round(v[i * 4 + c] / 17 + D[(i / w & 3) * 4 + (i % w & 3)] * .9)));
            b.writeUInt16BE(q(3) << 12 | q(0) << 8 | q(1) << 4 | q(2), i * 2);
        }
        out.push(b);
        if (w === 1)
            return Buffer.concat(out);
        const n = w / 2, s = new Float32Array(n * n * 4);
        for (let y = 0; y < n; y++)
            for (let x = 0; x < n; x++)
                for (let c = 0; c < 4; c++)
                    for (const k of [0, 1, w, w + 1])
                        s[(y * n + x) * 4 + c] += v[(y * 2 * w + x * 2 + k) * 4 + c] / 4;
        w = n;
        v = s;
    }
}

const list = load();
if (process.argv[2] === 'sheet') {
    const w = COLS * CELL, h = Math.ceil(list.length / COLS) * CELL,
          o = {w, h, rgb : Buffer.alloc(w * h * 3), a : Buffer.alloc(w * h, 255)};
    for (const f of list)
        for (let y = 0; y < 256; y++)
            f.rgb.copy(o.rgb, ((f.y + y) * w + f.x) * 3, y * 768, y * 768 + 768);
    for (const d of ['sheets', 'ai', 'new'])
        fs.mkdirSync(d, {recursive : true});
    fs.writeFileSync('sheets/letters.png', SL.png(o));
    console.log(w, h, list.map(f => f.name ?? '(alpha)').join(' '));
} else {
    const ai = readPng('ai/letters.png');
    list.forEach((f, i) => {
        if (!f.name || process.argv.length > 3 && !process.argv.includes(f.name))
            return;
        const p = sharp(f, f.rgb, ai, K), rgb = Buffer.from(p.v);
        const b = f.clear ? encode4444(f.H, p.v, sharp(list[i + 1], list[i + 1].rgb, ai, K).v)
                          : T.encodeP8({w : 1024, h : 1024, rgb}, f.H);
        fs.writeFileSync(`new/${f.name}.3df`, b);
        console.log(f.name, b.length, 'mean difference after shrinking', p.off.toFixed(2));
    });
}
