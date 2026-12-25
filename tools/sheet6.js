// node sheet6.js model texturePng outDir  -> outDir/model_oryginal6.png (original game mesh, six views)
const {readChunks, parseObject} = require('./msh_smooth.js'), fs = require('fs'), cp = require('child_process');
const [m, t, d] = process.argv.slice(2);
fs.mkdirSync(d, {recursive : true});
const c = readChunks(fs.readFileSync(__dirname + '/../models/' + (process.env.SRC || 'orig') + '/' + m + '.msh'));
let V = '', T = '', F = '', b = 1;
c.forEach((x, i) => {
    if (x.type !== 4)
        return;
    const o = parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw);
    for (const v of o.verts) {
        V += 'v ' + v.p.join(' ') + '\n';
        T += 'vt ' + v.uv[0] + ' ' + (1 - v.uv[1]) + '\n';
    }
    for (const f of o.faces)
        F += 'f ' + f.map(k => (k + b) + '/' + (k + b)).join(' ') + '\n';
    b += o.verts.length;
});
fs.writeFileSync(d + '/' + m + '_oryg.obj', V + T + F);
cp.execFileSync('node', [
    __dirname + '/obj_preview_tex.js', d + '/' + m + '_oryginal6.png', t, d + '/' + m + '_oryg.obj', '--grid6',
    '--cams', process.env.CAMS || '0,0.12,0,0;1.5708,0.12,0,1;3.1416,0.12,0,2;0.5,0.7,1,0;1.5708,0.7,1,1;3.7,0.7,1,2'
]);
