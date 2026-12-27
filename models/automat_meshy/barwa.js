// node barwa.js A.png in_game.png original.msh model.msh out.png : version B, the navy and the yellow get the colour they have in the game, the navy also the light and dark places of the same wall; measures the used parts of the textures
const L = require('./lib.js'), {clamp, mix, step, lum} = L, U = require('./uklad.js'),
      {wall} = require('./oryginal.js'), {used, at, yellow, navy, stats, show} = require('./miara.js');
const [inp, game, orig, model, out] = process.argv.slice(2), a = L.readPng(inp), g = L.readPng(game),
                               {W, D, FIELDS, ROWS, SLOPE, HW} = U, PAD = 8;

const maskA = used(a, model), now = stats(a, maskA), then = stats(g, used(g, orig));
const gain = then.yellow.map((x, q) => x / now.yellow[q]), mean = lum(now.navy), BIN = 12;
// colour of the navy in the game for every brightness: dark places are pure navy, light ones greyer
const shades = (() => {
    const m = used(g, orig), b = Array.from({length : 14}, () => [0, 0, 0, 0]);
    for (let i = 0; i < m.length; i++)
        if (m[i]) {
            const c = at(g, i), w = navy(c), k = Math.min(13, lum(c) / BIN | 0);
            c.forEach((x, q) => b[k][q] += x * w);
            b[k][3] += w;
        }
    return b.map(x => x.slice(0, 3).map(e => e / (lum(x) || 1)));
})();
const tint = l => {
    const k = clamp(l / BIN - .5, 1, 12.99), i = k | 0;
    return shades[i].map((x, q) => mix(x, shades[i + 1][q], k - i));
};
const soft = x => x < 215 ? x : 215 + 34 * (1 - Math.exp(-(x - 215) / 34));
const px = Buffer.from(a.rgb);
for (const [name, f] of Object.entries(FIELDS)) {
    const known = !['dark', 'bottom'].includes(name),
          light = known && wall(name, name === 'roof' ? .6 : 1.1, game, navy), w = Math.round(f.w * D),
          h = Math.round(f.h * D);
    for (let y = -PAD; y < h + PAD; y++)
        for (let x = -PAD; x < w + PAD; x++) {
            const [X, Y] = f.turned ? [ f.x + y, f.y + w - 1 - x ] : [ f.x + x, f.y + y ], i = Y * W + X, c = at(a, i),
                      l = lum(c), p = (x + .5) / D, q = (y + .5) / D;
            const glass = name === 'front' && q > SLOPE - ROWS.glass1 && q < SLOPE - ROWS.glass0 &&
                          Math.abs(p - HW) < U.halfWidth(SLOPE - q) - U.RAIL;
            const ky = yellow(c), kn = Math.max(navy(c), glass ? 1 - ky : 0, name === 'dark' ? .7 : 0) * (1 - ky);
            const there = known && light(clamp(p, 0, f.w - .01), clamp(q, 0, f.h - .01)),
                  k = there ? clamp(lum(there) / mean, .4, 1.5) ** (name === 'roof' ? 1 : .65) : 1;
            const deep = Math.max(0, mean + (l - mean) * 1.3) * k * (name === 'dark' ? .55 : 1),
                  pale = .6 * step(60, 135, l), own = 1 - ky - kn, blue = tint(deep);
            const gold = c.map((v, e) => v * gain[e]);
            // yellow and cream of the game share one hue, green is this part of red
            gold[1] = mix(gold[1], Math.min(gold[1], gold[0] * .885), .85);
            for (let e = 0; e < 3; e++) {
                const n = deep * mix(blue[e], 1, pale), z = gold[e], r = c[e] * [ 1.06, 1, .9 ][e];
                px[i * 3 + e] = Math.round(clamp(soft(n * kn + z * ky + r * own), 0, 255));
            }
        }
}
L.save(out, W, W, px);
console.log('odcien granatu wg jasnosci', shades.map(x => x.map(e => e.toFixed(2)).join('/')).join(' '));
show('A       ', now);
show('B       ', stats({...a, rgb : px}, maskA));
show('obecna  ', then);
