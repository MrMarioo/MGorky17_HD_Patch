// node pack.js BASE.dat OUT.dat : replaces the 37 monster icons in a sprite.dat and checks the result and the .hdi files
'use strict';
const fs = require('fs'), S = require('./scene.js');
const [base, out] = process.argv.slice(2), icons = Object.keys(S.MODELS), hdOld = `${S.ROOT}icons/hd/hdi/`;
const src = fs.readFileSync(base), n = src.readUInt32LE(0);

function entries(b) {
    return Array.from({length : n}, (_, i) => {
        const o = 32 + i * 128, a = b.readUInt32LE(o);
        return {
            name : b.toString('latin1', o + 16, o + 128).replace(/\0.*$/s, ''),
            at : a,
            data : b.subarray(a, a + b.readUInt32LE(o + 4))
        };
    });
}

const fresh = new Map(icons.map(i => [`icons\\${i}.spr`, fs.readFileSync(`${__dirname}/spr/icons__${i}.spr`)]));
const old = entries(src), head = Buffer.from(src.subarray(0, src.readUInt32LE(32))), body = [];
let pos = head.length;
old.forEach((e, i) => {
    const d = fresh.get(e.name) || e.data, pad = (32 - d.length % 32) % 32;
    head.writeUInt32LE(pos, 32 + i * 128);
    head.writeUInt32LE(d.length, 36 + i * 128);
    body.push(d, Buffer.alloc(pad));
    pos += d.length + pad;
});
fs.writeFileSync(out, Buffer.concat([ head, ...body ]));

const now = entries(fs.readFileSync(out));
const changed = now.filter((e, i) => !e.data.equals(old[i].data)).map(e => e.name);
const wrong =
    now.filter((e, i) => e.name !== old[i].name || !e.data.equals(fresh.get(e.name) || old[i].data) || e.at % 32);
if (changed.length !== icons.length || changed.some(c => !fresh.has(c)) || wrong.length)
    throw Error(`changed ${changed.length}, wrong ${wrong.length}`);

const ids = new Map(), dirs = [ hdOld, `${__dirname}/hdi/` ];
let count = 0;
for (const d of dirs)
    for (const f of fs.readdirSync(d)) {
        const b = fs.readFileSync(d + f),
              k = b.subarray(8 + 8, 8 + 20).toString('hex') + b.subarray(40, 44).toString('hex');
        if (ids.has(k))
            throw Error(`${f} looks like ${ids.get(k)}`);
        ids.set(k, f);
        count++;
        const spr = now.find(e => e.name.toLowerCase() === `icons\\${f.slice(0, -4)}.spr`.toLowerCase());
        if (!spr || !spr.data.subarray(0, 32).equals(b.subarray(8, 40)) || S.hash(spr.data) !== b.readUInt32LE(40))
            throw Error(`${f} does not belong to its small icon`);
    }
console.log(`entries ${n}, changed ${changed.length}, sharp icons ${count} of 160, all different, size ${
    src.length} -> ${pos}`);
