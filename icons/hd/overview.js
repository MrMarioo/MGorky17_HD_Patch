const fs = require('fs'), L = require('../../tools/spr_lib.js'), D = '../../game_tests/dat_n/';
const g = new Map();
for (const f of fs.readFileSync('../../game_tests/inne.txt', 'utf8').trim().split('\n')) {
    const b = fs.readFileSync(D + f), S = L.read(b), n = S.fr.length,
          id = b.subarray(8, 12 + 8 * Math.min(n, 2)).toString('hex');
    if (!g.has(id))
        g.set(id, []);
    g.get(id).push(f);
    console.log(f, S.fr.map(q => q.w + 'x' + q.h + (q.raw ? 'r' : '')).join(' '));
}
let k = 0;
for (const v of g.values())
    if (v.length > 1) {
        k++;
        console.log('KOLIZJA', v.join(' '));
    }
console.log('grup', g.size, 'kolizji', k);
