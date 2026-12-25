const fs = require('fs'), L = require('../tools/spr_lib.js');
fs.mkdirSync('png', {recursive : true});
let ok = 0, bad = [], fl = {};
for (const f of fs.readdirSync('orig')) {
    const s = fs.readFileSync('orig/' + f);
    if (s.toString('latin1', 0, 4) !== 'spr1')
        continue;
    try {
        const S = L.read(s);
        S.fr.forEach((x, i) => {
            for (const r of x.rows)
                for (const q of r)
                    if (q.px)
                        fl[x.raw] = (fl[x.raw] || 0) + q.px.length;
            if (x.w && x.h)
                fs.writeFileSync('png/' + f.replace('.spr', '') + '_' + i + '.png', L.png(L.img(x)));
        });
        L.write(S).equals(s) ? ok++ : bad.push(f + ' rozne');
    } catch (e) {
        bad.push(f + ' ' + e.message);
    }
}
console.log('identyczne', ok, 'inne', bad, 'flagi', fl);
