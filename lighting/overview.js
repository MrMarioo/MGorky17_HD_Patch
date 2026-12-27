// node overview.js : one line per unpacked battle in levels/: camera, grid, floor height against the depth map, original lights
const fs = require('fs'), Zb = require('./zbf.js'), KL = require('./camera_lev.js');
const num = (t, k) => {
    const m = t.match(new RegExp('\\b' + k + '\\s*=\\s*([-\\d.]+)', 'i'));
    return m ? +m[1] : null;
};
exports.level = n => {
    const d = __dirname + '/levels/' + n + '/', f = e => d + n + '.' + e, T = e => fs.readFileSync(f(e), 'latin1');
    const lev = T('lev'), cm = T('cm'), lts = T('lts'), q = Zb.load(f('zbf'));
    const g = {
        x : num(cm, 'centerX'),
        y : num(cm, 'centerY'),
        z : num(cm, 'centerZ'),
        r : num(cm, 'rotation'),
        sx : num(cm, 'xSize'),
        sy : num(cm, 'ySize'),
        w : num(cm, 'width'),
        h : num(cm, 'height')
    };
    g.map = cm.split(/\r?\n/).filter(l => /^[.O#a-zA-Z0-9]+$/.test(l) && l.length === g.w).slice(0, g.h);
    const omni = [
        ...lts.matchAll(
            /pos:\s*([-\d.]+),([-\d.]+),([-\d.]+),\s*color:\s*([\d.]+),([\d.]+),([\d.]+),\s*range:\s*([\d.]+)/g)
    ].map(m => m.slice(1).map(Number));
    const v3 = k => {
        const m = lts.match(new RegExp(k + '=([-\\d.,]+)'));
        return m ? m[1].split(',').map(Number) : null;
    };
    const persp = num(lev, 'perspective'), cfg = fs.existsSync(f('cfg'));
    const field = (c, r) => {
        const a = g.r || 0, X = (c + .5) * g.sx, Y = (r + .5) * g.sy;
        return [ g.x + X * Math.cos(a) - Y * Math.sin(a), g.y + X * Math.sin(a) + Y * Math.cos(a), g.z ];
    };
    const actors =
        [...lev.matchAll(/^\s*PlaceActor\(\s*"([^"]+)"\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?[\d.]+)/gm) ].map(
            m => ({n : m[1], c : +m[2], r : +m[3], o : +m[4]}));
    return {
        n,
        lev,
        q,
        g,
        omni,
        ambient : v3('ambient'),
        dir : v3('directionalColor'),
        shadow : v3('shadowLight'),
        persp,
        cfg,
        K : cfg && persp ? KL(f('lev'), f('cfg'), q.w, q.h) : null,
        field,
        actors,
        dirp : d
    };
};
if (require.main === module)
    for (const n of fs.readdirSync(__dirname + '/levels')
             .filter(n => fs.existsSync(`${__dirname}/levels/${n}/${n}.zbf`) &&
                          (!process.argv[2] || n.includes(process.argv[2])))) {
        try {
            const L = exports.level(n), {q, g, K} = L;
            let fl = '-';
            if (K) {
                const e = [];
                for (let r = 0; r < g.h; r++)
                    for (let c = 0; c < g.w; c++) {
                        const p = K.proj(L.field(c, r)), x = Math.round(p[0]), y = Math.round(p[1]);
                        if (x < 0 || y < 0 || x >= q.w || y >= q.h || !q.z[y * q.w + x])
                            continue;
                        e.push(K.unproj(x, y, K.zc(q.z[y * q.w + x]))[2] - g.z);
                    }
                e.sort((a, b) => a - b);
                fl = e.length
                         ? `${e.length}: ${
                                   [.1, .3, .5, .7, .9].map(t => e[Math.floor(e.length * t)].toFixed(0)).join(' ')}`
                         : 'brak';
            }
            console.log(n.padEnd(28), `${q.w}x${q.h}`, 'persp', L.persp, 'cfg', L.cfg ? 1 : 0, 'skala',
                num(L.lev, 'cameraScale'), `siatka ${g.w}x${g.h} pole ${g.sx} z ${g.z.toFixed(0)}`, '| podloga-z', fl,
                '| omni', L.omni.length, 'amb', L.ambient && L.ambient.map(v => v.toFixed(2)).join(), 'dir',
                L.dir && L.dir.map(v => v.toFixed(2)).join());
        } catch (e) {
            console.log(n, 'BLAD', e.message);
        }
    }
