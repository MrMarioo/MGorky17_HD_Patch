// Shared parts of painted_light.js and lamp_try.js.
const fs = require('fs'), path = require('path'), {execFile, spawnSync} = require('child_process'),
      S = require('../../tools/spr_lib.js');
const src = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8');
exports.readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
exports.savePng = (f, w, h, rgb) => fs.writeFileSync(f, S.png({w, h, rgb, a : Buffer.alloc(w * h, 255)}));

// Cores 6 and 7 of this computer calculate wrongly, so every script restarts itself on the others, below normal priority.
exports.safeCores = () => {
    if (process.env.SAFE_CORES)
        return;
    const a = [ process.execPath, ...process.argv.slice(1) ].map(a => `"${a}"`).join(' '),
          r = spawnSync('cmd', [ '/d', '/s', '/c', `"start "" /b /wait /belownormal /affinity FFFFFF3F ${a}"` ],
              {stdio : 'inherit', env : {...process.env, SAFE_CORES : '1'}, windowsVerbatimArguments : true});
    process.exit(r.status);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Previews run on the second graphics card (Intel) and leave the first one to the game. The level the user waits for (FIRST) does not queue.
const FIRST = '01__port_truck';
exports.slot = async () => {
    const dir = path.join(__dirname, 'lamp_work', '_slots');
    fs.mkdirSync(dir, {recursive : true});
    if (process.argv[2] === FIRST)
        return () => {};
    for (;;) {
        const game = await new Promise(r => execFile('tasklist', [ '/fi', 'imagename eq gorky17.exe', '/nh' ],
                                           (e, o) => r(/gorky17/i.test(o || ''))));
        for (let i = 0; i < (game ? 7 : 10); i++) {
            const d = path.join(dir, String(i));
            try {
                if (Date.now() - fs.statSync(d).mtimeMs > 180000)
                    fs.rmdirSync(d);
            } catch (e) {
            }
            try {
                fs.mkdirSync(d);
                return () => {
                    try {
                        fs.rmdirSync(d);
                    } catch (e) {
                    }
                };
            } catch (e) {
            }
        }
        await sleep(700);
    }
};
exports.run = async (f, a, env, tries = 1) => {
    for (let t = 1;; t++)
        try {
            return await new Promise(
                (ok, no) => execFile(f, a, {cwd : __dirname, env : {...process.env, ...env}, maxBuffer : 1 << 26},
                    (e, o, s) => e ? no(new Error((e.message + s).slice(-600))) : ok(o)));
        } catch (e) {
            if (t >= tries)
                throw e;
        }
};
// node sometimes dies in level2.js, --no-opt gets it through
exports.level2 = async (n, env) => {
    for (let t = 0;; t++)
        try {
            return await exports.run('node', [...(t > 3 ? [ '--no-opt' ] : []), 'level2.js', n ], env);
        } catch (e) {
            if (t > 5)
                throw e;
        }
};
exports.shape = f => {
    const b = fs.readFileSync(f), e = b.indexOf(10), J = JSON.parse(b.slice(0, e).toString('utf8')), N = J.W * J.H,
          a = new Float32Array(new Uint8Array(b.slice(e + 1)).buffer);
    J.height = a.slice(0, N);
    J.light = J.lamps.map((l, i) => a.slice(N * (i + 1), N * (i + 2)));
    return J;
};
exports.draw = async (bg, j, out) => {
    const f = out + '.json';
    fs.writeFileSync(f, JSON.stringify({bg, lines : [], dots : [], texts : [], ...j}));
    await exports.run('powershell',
        [ '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'draw_shapes.ps1', '-in', f, '-out', out ], {}, 2);
    fs.unlinkSync(f);
};
exports.blur = (a, W, H, r, mask) => {
    const t = new Float32Array(W * H), o = new Float32Array(W * H), wt = new Float32Array(W * H),
          wo = new Float32Array(W * H);
    const pass = (A, B, WA, WB, n, m, at) => {
        for (let j = 0; j < m; j++) {
            let s = 0, c = 0;
            for (let i = -r; i < n; i++) {
                if (i + r < n) {
                    s += A[at(i + r, j)];
                    c += WA[at(i + r, j)];
                }
                if (i - r - 1 >= 0) {
                    s -= A[at(i - r - 1, j)];
                    c -= WA[at(i - r - 1, j)];
                }
                if (i >= 0) {
                    B[at(i, j)] = s;
                    WB[at(i, j)] = c;
                }
            }
        }
    };
    const w0 = Float32Array.from(a, (x, i) => !mask || mask[i] ? 1 : 0), a0 = a.map((x, i) => x * w0[i]);
    pass(a0, t, w0, wt, W, H, (i, j) => j * W + i);
    pass(t, o, wt, wo, H, W, (i, j) => i * W + j);
    return o.map((x, i) => wo[i] > .5 ? x / wo[i] : 0);
};
