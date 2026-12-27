// node atlas.js SCRATCH out.png : puts the walls, the top, the bolts and the bottom into one texture
const L = require('./layout.js'), {writePng, loadFloat, clamp, sample, blur, random} = require('./lib.js');
const [dir, out] = process.argv.slice(2), {W, PAD} = L, m = new Float32Array(W * W * 3), rand = random(3);
const top = loadFloat(`${dir}/top.png`), bolts = loadFloat(`${dir}/w_bolts.png`), walls = {};
for (const name of Object.keys(L.WALLS))
    walls[name] = loadFloat(`${dir}/w_${name}.png`);
const mean = (t, use) => {
    const s = [ 0, 0, 0 ];
    let n = 0;
    for (let y = 0; y < t.h; y++)
        for (let x = 0; x < t.w; x++)
            if (use(x, y)) {
                n++;
                for (let g = 0; g < 3; g++)
                    s[g] += t.m[(y * t.w + x) * 3 + g];
            }
    return s.map(v => v / n);
};
const grey = c => .299 * c[0] + .587 * c[1] + .114 * c[2];

// the sides of the rim come from the Meshy basin, its top from the picture: the sides take the tint of the top
const wide = L.FLAT - 4;
const rimTop = mean(top, (x, y) => Math.min(x, y, top.w - 1 - x, top.h - 1 - y) < wide);
const low = Math.round((L.BOX.y[1] - L.RIM_LOW) * L.D) - 1;
const coarse = blur(top.m, top.w, top.h, 3, 3), grain = {
    w : top.w,
    h : top.h,
    m : top.m.map((v, i) => v - coarse[i])
};
const GRAIN = {
    front : [ 0, 0 ],
    back : [ 0, 1 ],
    right : [ 1, 0 ],
    left : [ 1, 1 ]
};
for (const [name, t] of Object.entries(walls)) {
    const own = mean(t, (x, y) => y < low);
    const gain = own.map((v, g) => rimTop[g] / grey(rimTop) / (v / grey(own)));
    for (let i = 0; i < t.w * low * 3; i++)
        t.m[i] *= gain[i % 3];
    // fine grain of the top of the rim, taken from the opposite side, so that the sides are not smoother than the top
    const [across, flip] = GRAIN[name], c = [ 0, 0, 0 ];
    for (let y = 0; y < low; y++)
        for (let x = 0; x < t.w; x++) {
            const d = 3 + (y + .5) / low * (L.FLAT - 7), e = (x + .5) / t.w;
            sample(grain, across ? (flip ? top.w - d : d) : e * top.w, across ? e * top.h : (flip ? top.h - d : d), c);
            for (let g = 0; g < 3; g++)
                t.m[(y * t.w + x) * 3 + g] += .7 * c[g];
        }
    // concrete and steel without the violet cast of the Meshy texture
    for (let y = 0; y < t.h; y++)
        for (let x = 0; x < t.w; x++) {
            const i = (y * t.w + x) * 3;
            if (y < low || y > t.h - 77)
                t.m[i + 1] = Math.max(t.m[i + 1], (t.m[i] + t.m[i + 2]) / 2 * .985);
        }
    console.log('brzeg z boku', grey(own).toFixed(0), 'z gory', grey(rimTop).toFixed(0), 'barwa',
        gain.map(v => v.toFixed(2)).join(' '));
}

const put = (f, at) => {
    for (let y = -PAD; y < f.hgt + PAD; y++)
        for (let x = -PAD; x < f.w + PAD; x++) {
            const X = f.x + x, Y = f.y + y;
            if (X < 0 || Y < 0 || X >= W || Y >= W)
                continue;
            const c = at(clamp(x, 0, f.w - 1), clamp(y, 0, f.hgt - 1));
            for (let g = 0; g < 3; g++)
                m[(Y * W + X) * 3 + g] = c[g];
        }
};
const from = (t, dx = 0) => (x, y) => t.m.subarray((y * t.w + x + dx) * 3, (y * t.w + x + dx) * 3 + 3);
const plate = mean(walls.back, (x, y) => y > walls.back.h - 60);
const rest = mean(top, () => true);
for (let i = 0; i < m.length; i++)
    m[i] = rest[i % 3];
put(L.TOP, from(top));
for (const [name, f] of Object.entries(L.WALLS))
    put(f, from(walls[name]));
L.BOLTS.forEach((f, i) => put(f, from(bolts, i * f.w)));
put(L.BOTTOM, () => {
    const k = .55 + .08 * rand();
    return plate.map(v => v * k);
});
writePng(out, W, W, m);
