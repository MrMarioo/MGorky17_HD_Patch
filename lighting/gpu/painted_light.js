// node painted_light.js LEVEL DIR: finds the light painted into the background of a level.
// DIR\painted.png: the original with a pixel grid next to a brightened copy with numbered light spots; DIR\painted.json and the printed list: place, colour, shape of every spot.
const fs = require('fs'), path = require('path'), T = require('./light_tools.js');
T.safeCores();
const [, , n, dirArg] = process.argv, dir = path.resolve(dirArg);
(async () => {
    fs.mkdirSync(dir, {recursive : true});
    const done = await T.slot();
    try {
        const f = path.join(dir, 'floor.shape');
        await T.level2(n, {OUT : path.join(dir, 'floor.g17l'), SHAPE : f});
        const L = T.shape(f), {w, h, W, H, S} = L, bg = T.readPng(`${__dirname}/../levels/${n}/o.png`), N = W * H;
        fs.unlinkSync(f);
        fs.unlinkSync(path.join(dir, 'floor.g17l'));
        // Upper fifth of the brightness in a window of 28 pixels: the light without the dark parts of the texture.
        const lum = new Float32Array(N), rgb = [ 0, 1, 2 ].map(() => new Float32Array(N));
        for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++) {
                const s = [ 0, 0, 0 ];
                let k = 0;
                for (let b = 0; b < S; b++)
                    for (let a = 0; a < S; a++) {
                        const X = x * S + a, Y = y * S + b;
                        if (X >= w || Y >= h)
                            continue;
                        for (let c = 0; c < 3; c++)
                            s[c] += bg.rgb[(Y * w + X) * 3 + c];
                        k++;
                    }
                const i = y * W + x;
                s.forEach((v, c) => rgb[c][i] = v / k);
                lum[i] = (.3 * s[0] + .59 * s[1] + .11 * s[2]) / k;
            }
        const top = new Float32Array(N), q = [];
        for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++) {
                q.length = 0;
                for (let b = Math.max(0, y - 3); b <= Math.min(H - 1, y + 3); b++)
                    for (let a = Math.max(0, x - 3); a <= Math.min(W - 1, x + 3); a++)
                        q.push(lum[b * W + a]);
                q.sort((a, b) => a - b);
                top[y * W + x] = q[q.length * .8 | 0];
            }
        const floor = Uint8Array.from(L.height, z => Math.abs(z) < 14 ? 1 : 0), spots = [];
        const find = (E, ok, kind, contrast, least) => {
            const far = T.blur(E, W, H, 24, ok), used = new Uint8Array(N),
                  order = [...E.keys() ].filter(i => ok[i] && E[i] > least).sort((a, b) => E[b] - E[a]);
            for (const s of order) {
                if (used[s])
                    continue;
                const lim = E[s] * .7, st = [ s ], cells = [];
                used[s] = 1;
                while (st.length) {
                    const i = st.pop(), x = i % W, y = i / W | 0;
                    cells.push(i);
                    for (const [a, b] of [[ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ]]) {
                        const X = x + a, Y = y + b, j = Y * W + X;
                        if (X >= 0 && Y >= 0 && X < W && Y < H && !used[j] && ok[j] && E[j] > lim) {
                            used[j] = 1;
                            st.push(j);
                        }
                    }
                }
                if (cells.length < 40 || E[s] < far[s] * contrast)
                    continue;
                const m = [ 0, 0 ], col = [ 0, 0, 0 ];
                let sw = 0;
                for (const i of cells) {
                    m[0] += i % W * E[i];
                    m[1] += (i / W | 0) * E[i];
                    sw += E[i];
                    for (let c = 0; c < 3; c++)
                        col[c] += rgb[c][i];
                }
                m[0] /= sw;
                m[1] /= sw;
                let xx = 0, yy = 0, xy = 0;
                for (const i of cells) {
                    const a = i % W - m[0], b = (i / W | 0) - m[1];
                    xx += a * a;
                    yy += b * b;
                    xy += a * b;
                }
                const d = Math.hypot((xx - yy) / 2, xy), a = (xx + yy) / 2, mx = Math.max(...col),
                      xs = cells.map(i => i % W), ys = cells.map(i => i / W | 0),
                      hs = cells.map(i => L.height[i]).sort((a, b) => a - b);
                spots.push({
                    kind,
                    at : m.map(v => Math.round(v * S)),
                    peak : [ s % W * S, (s / W | 0) * S ],
                    bright : Math.round(E[s]),
                    around : Math.round(far[s]),
                    colour : col.map(c => +(c / mx).toFixed(2)),
                    box : [ Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys) ].map(v => v * S),
                    long : +Math.sqrt((a + d) / Math.max(1e-3, a - d)).toFixed(1),
                    angle : Math.round(Math.atan2(2 * xy, xx - yy) * 90 / Math.PI),
                    height : Math.round(hs[hs.length >> 1]),
                    share : +(100 * cells.length / N).toFixed(1),
                    cells
                });
            }
        };
        // The floor is one material, so its slow changes are light; everything else has to stand out more.
        find(T.blur(top, W, H, 5, floor), floor, 'floor', 1.15, 14);
        find(T.blur(top, W, H, 2), new Uint8Array(N).fill(1), 'object', 1.45, 34);
        spots.sort((a, b) => b.bright * Math.sqrt(b.share) - a.bright * Math.sqrt(a.share));
        const keep = [];
        for (const s of spots)
            if (keep.length < 14 && !keep.some(k => k.cells.filter(i => s.set ? 0 : k.set.has(i)).length &&
                                                    s.cells.filter(i => k.set.has(i)).length >
                                                        .5 * Math.min(s.cells.length, k.cells.length))) {
                s.set = new Set(s.cells);
                keep.push(s);
            }
        const o = Buffer.alloc((w * 2 + 10) * h * 3), WW = w * 2 + 10;
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++)
                for (let c = 0; c < 3; c++) {
                    const v = bg.rgb[(y * w + x) * 3 + c];
                    o[(y * WW + x) * 3 + c] = v;
                    o[(y * WW + x + w + 10) * 3 + c] = 255 * Math.pow(v / 255, .55);
                }
        const raw = path.join(dir, 'painted_bg.png'), lines = [], dots = [], texts = [];
        T.savePng(raw, WW, h, o);
        for (const X0 of [0, w + 10])
            for (let x = 0; x < w; x += 100)
                for (let y = 0; y < h; y += 100) {
                    dots.push({x : X0 + x, y, r : 2, fill : '#ffffff'});
                    texts.push({x : X0 + x + 3, y : y + 1, s : `${x},${y}`, size : 12, c : '#ffffff', shade : 1});
                }
        keep.forEach((s, i) => {
            for (const j of s.cells)
                if ([ 1, -1, W, -W ].some(d => !s.set.has(j + d)))
                    dots.push({
                        x : w + 10 + j % W * S,
                        y : (j / W | 0) * S,
                        r : 1.2,
                        fill : s.kind === 'floor' ? '#40ff70' : '#ff5050'
                    });
            texts.push({
                x : w + 10 + s.at[0],
                y : s.at[1],
                s : String(i + 1),
                size : 24,
                c : s.kind === 'floor' ? '#40ff70' : '#ff7070',
                shade : 1,
                mid : 1
            });
        });
        const G = require('../overview.js').level(n);
        for (const a of L.actors) {
            dots.push({x : a.p[0], y : a.p[1], r : 5, fill : '#ffff00'});
            texts.push(
                {x : a.p[0] + 6, y : a.p[1] - 8, s : a.n.replace(/^\d\d.._/, ''), size : 12, c : '#ffff00', shade : 1});
        }
        const game = G.omni.map(l => ({
            at : G.K.proj(l.slice(0, 3)).slice(0, 2).map(Math.round),
            colour : l.slice(3, 6),
            range : l[6],
            above : Math.round((l[2] - G.g.z) * 47 / G.g.sx)
        }));
        for (const l of game) {
            dots.push({x : l.at[0], y : l.at[1], r : 9, line : '#40e0ff'});
            texts.push({x : l.at[0] + 11, y : l.at[1] - 8, s : 'game light', size : 13, c : '#40e0ff', shade : 1});
        }
        await T.draw(raw, {lines, dots, texts}, path.join(dir, 'painted.png'));
        fs.unlinkSync(raw);
        const sorted = top.slice().sort();
        const J = {
            level : n,
            size : [ w, h ],
            black : +(100 * top.filter(v => v < 12).length / N).toFixed(0),
            typical : Math.round(sorted[N >> 1]),
            game,
            spots : keep.map(({cells, set, ...s}, i) => ({no : i + 1, ...s, cells : [...cells ]}))
        };
        fs.writeFileSync(path.join(dir, 'painted.json'), JSON.stringify(J));
        console.log(`${n}: background ${w}x${h}, typical brightness ${J.typical}, black ${J.black}% of the picture`);
        for (const s of J.spots)
            console.log(`${s.no}. ${s.kind} centre ${s.at} brightest ${s.peak} brightness ${s.bright} (around ${
                s.around}) colour ${s.colour} box ${s.box} length/width ${s.long} at ${
                s.angle} deg, height above floor ${s.height}, ${s.share}% of the picture`);
        for (const l of game)
            console.log(`game light at ${l.at}, ${l.above} above the floor, colour ${l.colour}, range ${l.range}`);
        console.log('actors:',
            L.actors.map(a => `${a.n} ${a.p.slice(0, 2).map(Math.round)}`).join('; ') || 'placed by script, unknown');
    } finally {
        done();
    }
})().catch(e => {
    console.error(e);
    process.exit(1);
});
