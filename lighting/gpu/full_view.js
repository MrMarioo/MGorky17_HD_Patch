// node full_view.js LEVEL OUT.png [before]: the whole background of a battle or a walking room with its light (LEVEL.g17l), without characters; "before" puts the original on top
const {execFile} = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'),
      S = require('../../tools/spr_lib.js');
const s = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8'),
      rd = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [, , n, out, before] = process.argv,
                   H = rd(`${__dirname}/../${fs.existsSync(`${__dirname}/../levels/${n}`) ? 'levels' : 'rooms'}/${
                       n}/o.png`),
                   {w, h} = H, top = before ? h + 8 : 0, o = Buffer.alloc(w * (h + top) * 3),
                   M = new Float32Array(w * h), T = fs.mkdtempSync(path.join(os.tmpdir(), 'fv_'));
const steps = (n, s) => {
    const a = [];
    for (let i = 0; i < n - s; i += s - 80)
        a.push(i);
    a.push(Math.max(0, n - s));
    return [...new Set(a) ];
};
const part = (sx, sy) => {
    const f = `${T}/${sx}_${sy}`, b = Buffer.alloc(640 * 480 * 2);
    for (let y = 0; y < 480; y++)
        for (let x = 0; x < 640; x++) {
            const i = ((y + sy) * w + x + sx) * 3;
            b.writeUInt16LE((H.rgb[i] >> 3) << 11 | (H.rgb[i + 1] >> 2) << 5 | H.rgb[i + 2] >> 3, (y * 640 + x) * 2);
        }
    fs.writeFileSync(f + '.raw', b);
    return {sx, sy, f};
};
const join = ({sx, sy, f}) => {
    const k = fs.readFileSync(f + '.out.kg'), K = (x, y, c, of) => k[of + (y * 640 + x) * 4 + 2 - c];
    for (let y = sy ? 40 : 0; y < 480; y++)
        for (let x = sx ? 40 : 0; x < 640; x++) {
            M[(y + sy) * w + x + sx] = (.3 * K(x, y, 0, 0) + .59 * K(x, y, 1, 0) + .11 * K(x, y, 2, 0)) / 127.5;
            for (let c = 0; c < 3; c++)
                o[((y + sy + top) * w + x + sx) * 3 + c] = Math.min(
                    255, H.rgb[((y + sy) * w + x + sx) * 3 + c] * K(x, y, c, 0) / 127.5 + K(x, y, c, 640 * 480 * 4));
        }
};
const light = parts => new Promise((ok, no) => {
    const [p, ...more] = parts, list = T + '/more.txt';
    fs.writeFileSync(list, more.map(q => `${q.sx} ${q.sy} ${q.f}.raw|${q.f}.out\n`).join(''));
    const go = t => execFile(__dirname + '/test_quick.exe',
        [ process.env.G17L || n + '.g17l', p.f + '.raw', p.sx, p.sy, p.f + '.out' ].map(String),
        {cwd : __dirname, env : {...process.env, KLATKI : '3', KAFLE : list}},
        (e, so) => e ? t ? go(t - 1) : no(e) : ok(so.trim().split('\n').pop()));
    go(2);
});
(async () => {
    const q = [];
    for (const y of steps(h, 480))
        for (const x of steps(w, 640))
            q.push(part(x, y));
    const m = await light(q);
    q.forEach(join);
    if (before)
        H.rgb.copy(o, 0, 0, w * h * 3);
    fs.writeFileSync(out, S.png({w, h : h + top, rgb : o, a : Buffer.alloc(w * (h + top), 255)}));
    fs.rmSync(T, {recursive : true});
    if (process.env.KMAP)
        fs.writeFileSync(process.env.KMAP, Buffer.from(M.buffer));
    const S0 = M.sort(), at = f => S0[(S0.length - 1) * f | 0].toFixed(2);
    let a = 0, b = 0;
    for (let i = 0; i < w * h * 3; i++) {
        a += H.rgb[i];
        b += o[top * w * 3 + i];
    }
    console.log(n.padEnd(27), 'multiplier p25', at(.25), 'p50', at(.5), 'p90', at(.9), 'p99', at(.99),
        'mean brightness', (a / w / h / 3).toFixed(0), '->', (b / w / h / 3).toFixed(0));
})();
