// Shared by fit_pose.js and render.js: loads the posed models of an icon and rasterizes them.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..') + path.sep;
const A = require(ROOT + 'tools/anim_lib.js');
const {readChunks} = require(ROOT + 'tools/msh_smooth.js');
const SL = require(ROOT + 'tools/spr_lib.js');
const src = fs.readFileSync(ROOT + 'tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);

const MODELS = require('./settings.js').models;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [ a[0] / l, a[1] / l, a[2] / l ];
};

function shrink(t, size) {
    const kx = Math.max(1, Math.floor(t.w / size)), ky = Math.max(1, Math.floor(t.h / size));
    if (kx === 1 && ky === 1)
        return t;
    const w = Math.floor(t.w / kx), h = Math.floor(t.h / ky), d = Buffer.alloc(w * h * 3);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
            for (let c = 0; c < 3; c++) {
                let s = 0;
                for (let v = 0; v < ky; v++)
                    for (let u = 0; u < kx; u++)
                        s += t.rgb[((y * ky + v) * t.w + x * kx + u) * 3 + c];
                d[(y * w + x) * 3 + c] = s / kx / ky;
            }
    return {w, h, rgb : d};
}

function clips(name) {
    const a = fs.readFileSync(`${ROOT}models/_test_anim/pliki/${name}.ani`), out = [];
    let p = 4;
    for (let i = a.readUInt32LE(0); i > 0; i--) {
        const l = a.readUInt32LE(p), nm = a.toString('latin1', p + 4, p + 4 + l).replace(/\0.*$/s, '');
        p += 4 + l;
        const from = a.readUInt32LE(p), to = a.readUInt32LE(p + 4), k = a.readUInt32LE(p + 12);
        p += 16;
        for (let j = 0; j < k; j++)
            p += 4 + a.readUInt32LE(p) + 5;
        out.push({name : nm, from, to});
    }
    return out;
}

function load(icon, set, texSize) {
    const cache = {};
    return MODELS[icon].map(name => {
        const file = `${ROOT}models/${set === 'old' ? 'orig_all' : 'raw_all/gfx_3d'}/${name}.msh`;
        const names = readChunks(fs.readFileSync(file))
                          .filter(x => x.type === 9)
                          .map(x => x.raw.toString('latin1').match(/[\w#@.\-]+(?=\.3df)/i)[0].toLowerCase());
        const objects = A.load(file).map((o, i) => {
            const dirs = [ 'textures/out_all', 'models/porownanie/przed' ];
            if (set !== 'old')
                dirs.unshift('textures/new');
            const f = dirs.map(d => `${ROOT}${d}/${names[i]}.png`).find(q => fs.existsSync(q));
            if (!f)
                throw Error('no texture ' + names[i]);
            if (!cache[f]) {
                const t = readPng(f);
                cache[f] = shrink({w : t.w, h : t.h, rgb : t.rgb || t.d || t.data}, texSize);
            }
            return {o, t : cache[f]};
        });
        return {name, objects, bfr : A.bfr(`${ROOT}models/_test_anim/pliki/${name}.bfr`)};
    });
}

// frame -1 is the rest pose stored in the model
const pose = (m, frame) => m.objects.map(q => frame < 0 ? q.o.verts.map(v => v.p) : A.poseG(q.o, m.bfr, frame));

function camera(c) {
    const F = [ Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch) ];
    const R0 = [ Math.cos(c.yaw), 0, -Math.sin(c.yaw) ], U0 = cross(F, R0);
    const s = Math.sin(c.roll || 0), k = Math.cos(c.roll || 0);
    return {F, R : R0.map((v, i) => v * k + U0[i] * s), U : U0.map((v, i) => v * k - R0[i] * s)};
}

// Same as hd_hash in src/hdicon.h.
function hash(d) {
    let o = d.readUInt32LE(12), x = 2166136261;
    const w = d.readUInt16LE(16), h = d.readUInt16LE(18);
    for (let y = 0; y < h; y++) {
        const n = w & 0x8000 ? w & 0x7fff : d.readUInt16LE(o);
        for (let i = 0; i < n; i++, o += 2)
            x = Math.imul(x ^ d.readUInt16LE(o), 16777619) >>> 0;
    }
    return x || 1;
}

module.exports = {
    hash,
    ROOT,
    MODELS,
    A,
    SL,
    readPng,
    load,
    pose,
    camera,
    clips,
    dot,
    cross,
    norm
};
