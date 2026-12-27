// node models.js: puts the new models and their textures in out\Gorky17_HD_Models.zip
const fs = require('fs'), path = require('path');
const {spawnSync} = require('child_process');
const {readChunks} = require('../tools/msh_smooth.js');
const ROOT = path.join(__dirname, '..').replace(/\\/g, '/') + '/',
      OUT = path.join(__dirname, 'out').replace(/\\/g, '/') + '/';
const MODELS = ROOT + 'models/raw_all/gfx_3d', TEXTURES = ROOT + 'textures/new', ZIP = OUT + 'Gorky17_HD_Models.zip';

const pngs =
    new Map(fs.readdirSync(TEXTURES).filter(f => /\.png$/i.test(f)).map(f => [f.slice(0, -4).toLowerCase(), f]));
const used = new Set(), lines = [];
for (const f of fs.readdirSync(MODELS).filter(f => /\.msh$/i.test(f))) {
    const text = readChunks(fs.readFileSync(MODELS + '/' + f))
                     .filter(c => c.type === 9)
                     .map(c => c.raw.toString('latin1'))
                     .join('\0');
    const own = [...new Set(text.split(/[^\x20-\x7e]+/).map(s => s.split(/[\\/]/).pop().trim().toLowerCase())) ]
                    .map(s => pngs.get(s) || pngs.get(s.replace(/\.[^.]*$/, '')))
                    .filter(Boolean);
    own.forEach(p => used.add(p));
    lines.push(f.padEnd(28) + (own.join(', ') || '(texture from the game)'));
}

// Hard links, so that the files do not take space twice.
const DIR = OUT + 'models_zip/';
fs.rmSync(DIR, {recursive : true, force : true});
fs.mkdirSync(DIR + 'models', {recursive : true});
fs.mkdirSync(DIR + 'textures');
for (const l of lines) {
    const f = l.slice(0, 28).trim();
    fs.linkSync(MODELS + '/' + f, DIR + 'models/' + f);
}
for (const p of used)
    fs.linkSync(TEXTURES + '/' + p, DIR + 'textures/' + p);
fs.writeFileSync(DIR + 'LIST.txt',
    'Gorky 17 HD: new models and their textures.\r\n' +
        'models: .msh files of the game, with bones. Tools that read them: folder "tools" in the repository.\r\n' +
        'textures: PNG, before conversion to the .3df format of the game.\r\n\r\n' + lines.join('\r\n') + '\r\n');
fs.rmSync(ZIP, {force : true});
const r = spawnSync(process.env.SystemRoot + '/System32/tar.exe',
    [ '-a', '-c', '-f', ZIP, '-C', DIR, 'LIST.txt', 'models', 'textures' ], {stdio : 'inherit'});
fs.rmSync(DIR, {recursive : true});
if (r.status)
    process.exit(1);
const left = [...pngs.values() ].filter(p => !used.has(p));
console.log(`${lines.length} models, ${used.size} textures, ${(fs.statSync(ZIP).size / 1e6).toFixed(0)} MB`);
if (left.length)
    console.log('textures without a model: ' + left.join(', '));
