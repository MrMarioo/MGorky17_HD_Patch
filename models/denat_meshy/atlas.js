// the baked texels of the new texture as flat arrays, and small tools that work on them
const fs = require('fs'), {FIELDS, SIZE} = require('./bake.js');
const N = SIZE * SIZE;

exports.load = (folder, parts) => {
    const sum = new Float32Array(N * FIELDS);
    for (let k = 0; k < parts; k++) {
        const b = fs.readFileSync(`${folder}/bake_${k}.bin`), n = b.readUInt32LE(0), from = b.byteOffset + 4;
        const I = new Uint32Array(b.buffer.slice(from, from + n * 4)),
              V = new Float32Array(b.buffer.slice(from + n * 4, from + n * 4 + n * FIELDS * 4));
        for (let i = 0; i < n; i++)
            for (let e = 0; e < FIELDS; e++)
                sum[I[i] * FIELDS + e] += V[i * FIELDS + e];
    }
    const used = [];
    for (let i = 0; i < N; i++)
        if (sum[i * FIELDS])
            used.push(i);
    const take = first => {
        const a = new Float32Array(N * 3);
        for (const i of used)
            for (let e = 0; e < 3; e++)
                a[i * 3 + e] = sum[i * FIELDS + first + e] / sum[i * FIELDS];
        return a;
    };
    return {used : Uint32Array.from(used), color : take(1), place : take(4), high : take(7), low : take(10)};
};

// average of the covered texels in a square of 2 r + 1, for `width` values a texel
exports.blur = (used, a, width, r) => {
    const out = new Float32Array(a.length), S = SIZE + 1, on = new Uint8Array(N), sum = new Float64Array(S * S);
    for (const i of used)
        on[i] = 1;
    const fill = f => {
        for (let y = 0; y < SIZE; y++) {
            let row = 0;
            for (let x = 0; x < SIZE; x++) {
                const i = y * SIZE + x;
                row += on[i] ? f(i) : 0;
                sum[(y + 1) * S + x + 1] = sum[y * S + x + 1] + row;
            }
        }
    };
    const box = i => {
        const x = i % SIZE, y = (i - x) / SIZE, x0 = Math.max(0, x - r), y0 = Math.max(0, y - r),
              x1 = Math.min(SIZE, x + r + 1), y1 = Math.min(SIZE, y + r + 1);
        return sum[y1 * S + x1] - sum[y0 * S + x1] - sum[y1 * S + x0] + sum[y0 * S + x0];
    };
    fill(() => 1);
    const count = new Float32Array(N);
    for (const i of used)
        count[i] = box(i);
    for (let e = 0; e < width; e++) {
        fill(i => a[i * width + e]);
        for (const i of used)
            out[i * width + e] = box(i) / count[i];
    }
    return out;
};

// texels without a colour take the one of the closest covered texel
exports.spill = (used, px) => {
    const from = new Int32Array(N).fill(-1);
    let edge = used;
    for (const i of used)
        from[i] = i;
    while (edge.length) {
        const next = [];
        for (const i of edge) {
            const x = i % SIZE;
            for (const j of [x ? i - 1 : -1, x < SIZE - 1 ? i + 1 : -1, i - SIZE, i + SIZE])
                if (j >= 0 && j < N && from[j] < 0) {
                    from[j] = from[i];
                    next.push(j);
                }
        }
        edge = next;
    }
    for (let i = 0; i < N; i++)
        for (let e = 0; e < 3; e++)
            px[i * 3 + e] = px[from[i] * 3 + e];
};
exports.SIZE = SIZE;
exports.N = N;
