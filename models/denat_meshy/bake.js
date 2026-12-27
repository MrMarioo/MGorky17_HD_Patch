// node bake.js in.glb source.png base.mb posed.mb low.mb low.uv out.bin PART PARTS : colour, place in the standing pose and surface direction for every texel of the new texture; low mesh -> closest place on the posed mesh -> the same place before posing -> closest place on the Meshy model.
// out.bin = u32 texels, then u32 index[] and f32 values[FIELDS] per texel: weight, colour * 3, place * 3, direction on the posed mesh * 3, direction on the low mesh * 3 (sums, to be divided by the weight)
const fs = require('fs'), {readPng} = require('./image.js'), {Near} = require('./near.js');
const {loadGlb, loadMb, layDown, weld, normals, unit} = require('./mesh.js');
const FIELDS = 13, SIZE = 2048, SAMPLES = 2;
module.exports = {
    FIELDS,
    SIZE
};

if (require.main === module) {
    const [glb, png, baseFile, posedFile, lowFile, uvFile, out, part, parts] = process.argv.slice(2);
    const full = loadGlb(glb), base = loadMb(baseFile), posed = loadMb(posedFile), low = loadMb(lowFile);
    layDown(full.P);
    if (Buffer.compare(Buffer.from(base.I.buffer), Buffer.from(posed.I.buffer)))
        throw new Error('base i posed maja inne trojkaty');
    const raw = fs.readFileSync(uvFile),
          uv = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
    const W = weld(low.P), NL = normals(low.P, low.I.map(v => W[v])), NP = normals(posed.P, posed.I),
          NB = normals(base.P, base.I);
    const onPosed = new Near(posed.P, posed.I, .25), onFull = new Near(full.P, full.I, .12), src = readPng(png);
    const mix = (A, i, w, size) => {
        const r = [];
        for (let e = 0; e < size; e++)
            r.push(A[i[0] * size + e] * w[0] + A[i[1] * size + e] * w[1] + A[i[2] * size + e] * w[2]);
        return r;
    };
    const sample = (u, v) => {
        const x = u * src.w - .5, y = v * src.h - .5, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
        const at = (a, b, e) => src.rgb[(((b + src.h) % src.h) * src.w + (a + src.w) % src.w) * 3 + e];
        return [ 0, 1, 2 ].map(e => (at(ix, iy, e) * (1 - fx) + at(ix + 1, iy, e) * fx) * (1 - fy) +
                                    (at(ix, iy + 1, e) * (1 - fx) + at(ix + 1, iy + 1, e) * fx) * fy);
    };
    const texels = new Map(), S = SIZE * SAMPLES;
    let samples = 0, far = 0, worst = 0;
    for (let t = +part; t < low.I.length / 3; t += +parts) {
        const [ax, ay, bx, by, cx, cy] = [...uv.subarray(t * 6, t * 6 + 6) ].map(v => v * S - .5);
        const D = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), I = [ 0, 1, 2 ].map(e => low.I[t * 3 + e]);
        if (!D)
            continue;
        const see = (x, y, p, q, r) => {
            const place = mix(low.P, I, [ p, q, r ], 3), dir = unit(mix(NL, I, [ p, q, r ], 3));
            const hit = onPosed.find(place, dir);
            if (hit.t < 0)
                return;
            samples++;
            far += hit.d > .15;
            worst = Math.max(worst, hit.d);
            const H = [ 0, 1, 2 ].map(e => posed.I[hit.t * 3 + e]), stood = mix(base.P, H, hit.w, 3);
            const g = onFull.find(stood, unit(mix(NB, H, hit.w, 3)), 1, .3);
            const F = [ 0, 1, 2 ].map(e => full.I[g.t * 3 + e]), c = sample(...mix(full.T, F, g.w, 2));
            const k = (y >> 1) * SIZE + (x >> 1);
            let s = texels.get(k);
            if (!s)
                texels.set(k, s = new Float32Array(FIELDS));
            [1, ...c, ...stood, ...unit(mix(NP, H, hit.w, 3)), ...dir].forEach((v, e) => s[e] += v);
        };
        let hits = 0;
        for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(S - 1, Math.max(ay, by, cy)); y++)
            for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(S - 1, Math.max(ax, bx, cx));
                 x++) {
                const p = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / D,
                      q = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / D;
                if (p < 0 || q < 0 || p + q > 1)
                    continue;
                hits++;
                see(x, y, p, q, 1 - p - q);
            }
        if (!hits)
            see(Math.round((ax + bx + cx) / 3), Math.round((ay + by + cy) / 3), 1 / 3, 1 / 3, 1 / 3);
    }
    const index = Uint32Array.from(texels.keys()), values = new Float32Array(index.length * FIELDS);
    let i = 0;
    for (const s of texels.values())
        values.set(s, FIELDS * i++);
    fs.writeFileSync(out, Buffer.concat([
        Buffer.from(Uint32Array.of(index.length).buffer), Buffer.from(index.buffer), Buffer.from(values.buffer)
    ]));
    console.log('czesc', part, 'probki', samples, 'dalej niz 0.15', far, 'najdalej', worst.toFixed(2));
}
