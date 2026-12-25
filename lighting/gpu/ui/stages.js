// node stages.js REPEATS - staged removal of the three readbacks, interleaved runs, variant numbers as in variants.js
const cp = require('child_process');
const R = +process.argv[2] || 5, V = [ '2 0 1', '5 0 7', '10 0 7', '7 0 7', '2 8 1', '7 8 7' ], S = {};
for (let r = 0; r < R; r++)
    for (const l of [0, 120, 700])
        for (const v of V) {
            const o = cp.spawnSync(__dirname + '/test.exe', [...v.split(' '), l, 1, 260 ].map(String), {
                            cwd : __dirname,
                            encoding : 'latin1'
                        }).stdout;
            const g = k => +o.match(new RegExp(k + ' dr[\\d.]+ rd([\\d.]+)'))[1];
            (S[l + ' | ' + v] ??= []).push([
                +o.match(/fps_ms=([\d.]+)/)[1], +o.match(/klatka=[\d.]+\/([\d.]+)/)[1], g('z') + g('tlo') + g('ui')
            ]);
        }
const q = (a, i) => {
    a = a.map(x => x[i]).sort((x, y) => x - y);
    return a[0].toFixed(2) + '/' + a[a.length >> 1].toFixed(2)
};
for (const k in S)
    console.log(k.padEnd(14), 'calosc', q(S[k], 0), ' klatka', q(S[k], 1), ' odczyty', S[k][0][2]);
