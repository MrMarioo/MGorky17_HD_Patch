// node unit.js: compares the probe files (game camera, hero size) with camera_lev.js; hero height against the port levels gives the unit of each level
const fs = require('fs'), O = require('./overview.js');
const D = __dirname + '/../game_tests/game_copy/mod/';
exports.probe = n => {
    const t = fs.readFileSync(D + 'probe_' + n + '.txt', 'latin1'), v = k => {
        const m = t.match(new RegExp('^' + k + ' (.*)$', 'm'));
        return m ? m[1].trim().split(/\s+/).map(Number) : null;
    };
    const body = [...t.matchAll(/^body (.*?) lo (\S+) (\S+) (\S+) hi (\S+) (\S+) (\S+)/gm) ].map(
        m => ({n : m[1].replace(/.*\\/, ''), lo : m.slice(2, 5).map(Number), hi : m.slice(5, 8).map(Number)}));
    return {
        M : v('M'),
        T : v('T'),
        scale : v('scale')[0],
        persp : v('persp')[0],
        scroll : v('scroll'),
        body,
        amb : v('amb'),
        dir : v('dir'),
        omni : [...t.matchAll(/^omni (.*) r (\S+) c (.*)$/gm) ].map(
            m => ({p : m[1].split(' ').map(Number), r : +m[2], c : m[3].split(' ').map(Number)}))
    };
};
if (require.main === module)
    for (const f of fs.readdirSync(D).filter(f => /^probe_/.test(f))) {
        const n = f.slice(6, -4), p = exports.probe(n),
              H = p.body.filter(b => /^(foreigner|sullivan|owicz|trantigne|mor|bt|canad|pol|fre|kan)/i.test(b.n));
        let cam = '';
        try {
            const L = O.level(n);
            if (L.K) {
                // The game puts the scroll of the background into the matrix as a shift of the picture centre.
                const sx = (L.K.SX - p.scroll[0]) / 320, sy = (L.K.SY - p.scroll[1]) / 240, A = [...L.K.M, ...L.K.T ],
                      B = [...p.M, ...p.T ],
                      W = [ 0, 1, 2, 9 ].map((i, j) => [i, [ 6, 7, 8, 11 ][j], -sx]).concat([ 3, 4, 5,
                          10 ].map((i, j) => [i, [ 6, 7, 8, 11 ][j], sy]));
                for (const [i, k, q] of W)
                    A[i] += q * A[k];
                cam = 'cam ' + Math.max(...A.map((m, i) => Math.abs(m - B[i]))).toFixed(4) + ' pole ' + L.g.sx + ' S ' +
                      L.K.S;
            }
        } catch (e) {
            cam = e.message.slice(0, 40);
        }
        console.log(n.padEnd(30), 'scale', p.scale, cam, '|',
            p.body.slice(0, 5).map(b => b.n + ':' + (b.hi[2] - b.lo[2]).toFixed(0)).join(' '));
    }
