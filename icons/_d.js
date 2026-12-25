const fs = require('fs');
const u = (s, o, n) => Array.from({length : n}, (_, i) => s.readUInt16LE(o + i * 2).toString(16)).join(' ');
for (const f of ['menu.spr', 'fonts.spr', 'border.spr'])
    console.log(f, u(fs.readFileSync('orig/' + f), 0, 60));
for (const [f, fr, y] of [[ 'icons__sullivan.spr', 0, 62 ], [ 'icons__sphinks.spr', 0, 52 ],
         [ 'icons__crazytablets.spr', 0, 0 ], [ 'icons__truncheon.spr', 1, 20 ], [ 'icons__medusa.spr', 0, 25 ],
         [ 'dialog_box.spr', 0, 1 ]]) {
    const s = fs.readFileSync('orig/' + f);
    let o = s.readUInt32LE(12 + fr * 8);
    for (let i = 0; i < y; i++)
        o += s.readUInt16LE(o) * 2;
    const l = s.readUInt16LE(o);
    console.log('\n' + f, 'w', s.readUInt16LE(16 + fr * 8), 'h', s.readUInt16LE(18 + fr * 8), 'wiersz', y, 'len', l,
        '|', u(s, o, Math.min(l + 6, 120)));
}
