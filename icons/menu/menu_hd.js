// The menu background of a language version (menu_a-d.3df, 256x128) in 2048x1024. PACK = its other.dat, DIR = the working folder, OUT = the result.
// node menu_hd.js first, ai.sh DIR/first, node menu_hd.js second, ai.sh DIR/second, node menu_hd.js build
'use strict';
const fs = require('fs'), path = require('path');
const SL = require('../../tools/spr_lib.js'), {readPng} = require('../../tools/pngread.js'),
      {sharp, PAD} = require('../panel/panel_hd.js');
const src = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8');
const T = new Function('require', src.slice(0, src.indexOf('// ---------- commands')).replace('\'use strict\';', '') +
                                      ';return {decode3df,encodeP8};')(require);
const {PACK, DIR, OUT} = process.env, W = 256, H = 128;
const PLACE = {
    menu_b : [ 0, 0 ],
    menu_d : [ 1, 0 ],
    menu_a : [ 0, 1 ],
    menu_c : [ 1, 1 ]
};

function load() {
    const b = fs.readFileSync(PACK), tiles = {};
    for (let i = 0; i < b.readUInt32LE(0); i++) {
        const r = b.subarray(32 + i * 128, 160 + i * 128), at = r.readUInt32LE(0),
              name = path.win32.basename(r.toString('latin1', 16).replace(/\0.*$/s, ''), '.3df').toLowerCase();
        if (PLACE[name])
            tiles[name] = T.decode3df(b.subarray(at, at + r.readUInt32LE(4)));
    }
    return tiles;
}

// Copies the part of a tile between its own picture and the whole one, S times the size of the game's textures.
function copy(name, tile, whole, S, join) {
    const w = W * S, h = H * S, [ px, py ] = PLACE[name];
    for (let y = 0; y < h; y++) {
        const at = ((py * h + y) * w * 2 + px * w) * 3;
        if (join)
            tile.copy(whole, at, y * w * 3, (y + 1) * w * 3);
        else
            whole.copy(tile, y * w * 3, at, at + w * 3);
    }
    return tile;
}

// The picture gets a margin, sharp needs the pixels around it.
function sheet(folder, w, h, rgb) {
    const sw = w + 2 * PAD, sh = h + 2 * PAD, out = Buffer.alloc(sw * sh * 3),
          near = (v, n) => Math.min(n - 1, Math.max(0, v - PAD));
    for (let y = 0; y < sh; y++)
        for (let x = 0; x < sw; x++)
            for (let c = 0; c < 3; c++)
                out[(y * sw + x) * 3 + c] = rgb[(near(y, h) * w + near(x, w)) * 3 + c];
    for (const d of ['sheets', 'ai'])
        fs.mkdirSync(`${DIR}/${folder}/${d}`, {recursive : true});
    fs.writeFileSync(
        `${DIR}/${folder}/sheets/menu.png`, SL.png({w : sw, h : sh, rgb : out, a : Buffer.alloc(sw * sh, 255)}));
}

function bigger(folder, w, h, rgb, scale) {
    const p = sharp({w, h, x : PAD, y : PAD}, rgb, readPng(`${DIR}/${folder}/ai/menu.png`), scale);
    console.log(folder, 'mean difference after shrinking', p.off.toFixed(2));
    return Buffer.from(p.v);
}

const tiles = load(), whole = Buffer.alloc(W * H * 4 * 3), step = process.argv[2];
for (const name in PLACE)
    copy(name, tiles[name].rgb, whole, 1, true);
if (step === 'first')
    sheet('first', W * 2, H * 2, whole);
else {
    const middle = bigger('first', W * 2, H * 2, whole, 4);
    if (step === 'second')
        sheet('second', W * 8, H * 8, middle);
    else {
        const all = bigger('second', W * 8, H * 8, middle, 2);
        fs.mkdirSync(OUT, {recursive : true});
        for (const name in PLACE) {
            const rgb = copy(name, Buffer.alloc(W * H * 64 * 3), all, 8, false);
            fs.writeFileSync(`${OUT}/${name}.3df`, T.encodeP8({w : W * 8, h : H * 8, rgb}, tiles[name].H));
        }
        fs.writeFileSync(
            `${DIR}/menu.png`, SL.png({w : W * 16, h : H * 16, rgb : all, a : Buffer.alloc(all.length / 3, 255)}));
    }
}
