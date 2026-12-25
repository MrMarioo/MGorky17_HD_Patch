// node colours.js GAME_DIR - counts RGB565 values used by every .spr in every sprite.dat, to pick a colour key
const fs = require('fs'), path = require('path'), S = require('../../../tools/spr_lib.js');
const cnt = new Uint32Array(65536);
let files = 0, bad = 0;
const who = {};

function walk(d) {
    let r = [];
    for (const e of fs.readdirSync(d, {withFileTypes : true})) {
        const p = path.join(d, e.name);
        if (e.isDirectory())
            r = r.concat(walk(p));
        else if (/^sprite\.dat$/i.test(e.name))
            r.push(p);
    }
    return r;
}

for (const f of [...walk(process.argv[2] + '/dat'), ...walk(process.argv[2] + '/mod/dat')]) {
    const b = fs.readFileSync(f), n = b.readUInt32LE(0);
    for (let i = 0; i < n; i++) {
        const o = 32 + i * 128, nm = b.toString('latin1', o + 16, o + 128).split('\0')[0];
        if (!/\.spr$/i.test(nm))
            continue;
        const a = b.readUInt32LE(o), s = b.readUInt32LE(o + 4);
        try {
            const q = S.read(b.subarray(a, a + s));
            files++;
            for (const fr of q.fr)
                for (const r of fr.rows)
                    for (const c of r)
                        if (c.px)
                            for (const v of c.px) {
                                cnt[v]++;
                                if (v === 0xF81F || v === 0x7C1F)
                                    (who[v.toString(16)] ??= new Set()).add(nm);
                            }
        } catch (e) {
            bad++;
            console.log(path.basename(path.dirname(f)), nm, e.message);
        }
    }
}
const free = [];
for (let i = 0; i < 65536; i++)
    if (!cnt[i])
        free.push(i);
console.log('spr', files, 'bad', bad, 'F81F', cnt[0xF81F], 'free', free.length);
for (const k in who)
    console.log(k, [...who[k] ].slice(0, 10).join(' '));
const sat = free.filter(v => (v >> 11) > 28 && (v & 31) > 28 && ((v >> 5) & 63) < 12);
console.log('free magentas', sat.map(v => v.toString(16)).join(' '));
