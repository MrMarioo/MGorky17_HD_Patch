// The versions of the game. Each language on Steam has its own gorky17.exe and a few different files in dat. GOG has one exe for all
// languages and the same files in dat as Steam. The package is the same for all.
// node languages.js: writes versions.txt and extras\NAME.bin from out\index.txt and the original files in game_tests\languages\NAME
// node languages.js build: writes out\versions.rc for build_setup.bat
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const {execFileSync} = require('child_process');
const {readPng} = require('../tools/pngread.js');
const ROOT = path.join(__dirname, '..').replace(/\\/g, '/') + '/', OUT = __dirname + '/out/';
const GAMES = ROOT + 'game_tests/languages/', PICTURES = ROOT + 'icons/languages/';
const GOG = GAMES + 'gorky17_gog.exe';
const LIST = __dirname + '/versions.txt', EXTRAS = __dirname + '/extras/';
const md5 = b => crypto.createHash('md5').update(b).digest('hex');

// The version whose picture of the save slot has the text of this one
const SAVE = {
    english : 'english',
    french : 'english',
    german : 'english',
    russian : 'russian'
};

// Files that the mod and the version both change, and the version's own picture has to stay. Its sharp copy is in the extras.
const OWN = {
    russian : /^gfx_3d\\textures\\menu_[a-d]\.3df$/
};

const packageSum = () => fs.readFileSync(__dirname + '/package.txt', 'utf8').split(' ')[0];
const names = () => fs.readdirSync(GAMES).filter(n => fs.existsSync(GAMES + n + '/gorky17.exe')).sort();

function entries(b) {
    const m = new Map();
    for (let i = 0; i < b.readUInt32LE(0); i++) {
        const r = b.subarray(32 + i * 128, 160 + i * 128), at = r.readUInt32LE(0), size = r.readUInt32LE(4);
        m.set(r.toString('latin1', 16).replace(/\0.*$/s, '').toLowerCase(),
            {record : 32 + i * 128, at, size, bytes : b.subarray(at, at + size)});
    }
    return m;
}

// What has to be done differently when the archive is made from another version than the Polish one, which the package describes:
// "move AT SHIFT": the player's files from the Polish offset AT on are SHIFT bytes further
// "add AT SIZE": the player's bytes that go to the end, "put AT VALUE": the 32-bit number that replaces the one at AT of the result
function recipe(polish, other, mod, keep) {
    const P = entries(polish), V = entries(other), M = entries(mod), steps = [], puts = [];
    let shift = 0, end = mod.length;
    if (P.size !== V.size || [...P.keys() ].some(n => !V.has(n)))
        throw new Error('not the same files');
    for (const [name, p] of [...P].sort((a, b) => a[1].at - b[1].at)) {
        const v = V.get(name), m = M.get(name);
        if (p.size && v.at - p.at !== shift)
            steps.push([ 'move', p.at, shift = v.at - p.at ]);
        if (v.bytes.equals(p.bytes))
            continue;
        const changed = !m || !m.bytes.equals(p.bytes);
        if (changed && !keep?.test(name))
            throw new Error(`${name} is changed by the mod and different in this version`);
        if (v.size === p.size && !changed)
            continue;
        const size = v.size + 31 & ~31;
        puts.push([ 'put', m.record, end ], [ 'put', m.record + 4, v.size ]);
        steps.push([ 'add', v.at, size ]);
        end += size;
    }
    return [...steps, ...puts ];
}

// The same as write_files in install.h
function result(parts, steps, old, mod) {
    const moves = steps.filter(s => s[0] === 'move'), out = [];
    for (const [kind, at, size] of parts) {
        const shift = kind === 'new' ? 0 : (moves.filter(m => m[1] <= at).pop() || [ 0, 0, 0 ])[2];
        out.push((kind === 'new' ? mod : old).subarray(at + shift, at + shift + size));
    }
    for (const [kind, at, size] of steps)
        if (kind === 'add')
            out.push(old.subarray(at, at + size));
    const b = Buffer.concat(out);
    for (const [kind, at, value] of steps)
        if (kind === 'put')
            b.writeUInt32LE(value, at);
    return b;
}

// Every file is the one of the mod where the mod changes it, and the player's own otherwise.
function verify(made, polish, other, mod, keep) {
    const R = entries(made), P = entries(polish), V = entries(other), M = entries(mod);
    if (R.size !== M.size)
        throw new Error('files are missing');
    for (const [name, r] of R) {
        const p = P.get(name), m = M.get(name), own = p && m.bytes.equals(p.bytes) || keep?.test(name);
        if (r.at + r.size > made.length || !r.bytes.equals(own ? V.get(name).bytes : m.bytes))
            throw new Error(name + ' came out wrong');
    }
}

// The Russian version has no sprite.kdt. In the others it is a copy of sprite.dat.
function original(name, file) {
    const f = [ file, file.replace(/\.kdt$/, '.dat') ].find(f => fs.existsSync(`${GAMES}${name}/${f}`));
    return {bytes : fs.readFileSync(`${GAMES}${name}/${f}`), other : f === file ? [] : [ f ]};
}

function versions() {
    const index = fs.readFileSync(OUT + 'index.txt', 'utf8').split('\n').map(l => l.split('\t'));
    const pieces = fs.readFileSync(OUT + 'pieces.txt', 'utf8').split('\n').map(l => l.split('|')[2]);
    const text = [ 'package\t' + packageSum() ], files = new Map(), known = new Set([ md5(fs.readFileSync(GOG)) ]);
    const read = f => files.get(f) || files.set(f, fs.readFileSync(f)).get(f);
    const all = names();
    for (const [version, name, file] of [...all.map(n => [n, n, GAMES + n + '/gorky17.exe']),
             ...all.map(n => ['gog_' + n, n, GOG])]) {
        const exe = fs.readFileSync(file), before = md5(exe);
        exe[exe.readUInt32LE(60) + 22] |= 0x20;
        const shared = known.has(before) ? [ md5(original(name, 'dat/common/sprite.dat').bytes) ] : [];
        known.add(before);
        text.push([ 'exe', version, before, md5(exe), ...shared ].join('\t'));
        let piece = 0;
        for (let i = 0; i < index.length; i++) {
            const f = index[i];
            if (f[0] === 'file')
                piece++;
            if (f[0] !== 'build')
                continue;
            const parts = index.slice(i + 1, i + 1 + +f[7]).map(([ kind, at, size ]) => [kind, +at, +size]);
            const mod = read(pieces[piece]);
            piece += parts.filter(p => p[0] === 'new').length;
            const polish = read(GAMES + 'polish/' + f[6]), {bytes : other, other : source} = original(name, f[6]);
            const steps = recipe(polish, other, mod, OWN[name]), made = result(parts, steps, other, mod);
            verify(made, polish, other, mod, OWN[name]);
            if (name === 'polish' && md5(made) !== f[2])
                throw new Error(f[3] + ' is not the archive of the package');
            text.push([ 'build', f[3], md5(other), md5(made), ...source ].join('\t'), ...steps.map(s => s.join('\t')));
        }
    }
    fs.writeFileSync(LIST, text.join('\n') + '\n');
    console.log(text.join('\n'));
}

const saveSprite = name => entries(fs.readFileSync(`${GAMES}${name}/dat/common/sprite.dat`)).get('save.spr').bytes;
const frames = b => b.subarray(b.readUInt32LE(12));
const background = b => b.subarray(b.readUInt32LE(12), b.readUInt32LE(20));

// save.spr is the only sharp picture with text. The patch recognizes it by the first 32 bytes of the game's file.
// The German one has a third frame, an old cursor.
function savePicture(name) {
    const own = saveSprite(name), count = own.readUInt32LE(8), text = frames(saveSprite(SAVE[name]));
    if (!frames(own).subarray(0, text.length).equals(text) || !background(own).equals(background(saveSprite('polish'))))
        throw new Error(name + ' needs its own picture of the save slot');
    const files = [ PICTURES + 'save_0.png', `${PICTURES}${SAVE[name]}/save_1.png` ];
    for (let i = files.length; i < count; i++)
        files.push(`${PICTURES}${name}/save_${i}.png`);
    const head = Buffer.from('HDI1\0\0\0\0', 'latin1');
    head.writeUInt32LE(count, 4);
    const parts = [ head, own.subarray(0, 32) ];
    for (const file of files) {
        const {w, h, px, alpha} = readPng(file), size = Buffer.alloc(12), b = Buffer.alloc(w * h * 4);
        [w / 3, h / 3, 3].forEach((x, i) => size.writeUInt32LE(x, i * 4));
        for (let i = 0; i < w * h; i++)
            b.set([ px[i * 3 + 2], px[i * 3 + 1], px[i * 3], alpha[i] ], i * 4);
        parts.push(size, b);
    }
    return Buffer.concat(parts);
}

// A small package with the files of the mod that have text: the picture of the save slot and the sharp accented letters of the menu.
function extras(name) {
    if (!SAVE[name])
        throw new Error(name + ' has no picture of the save slot');
    const letters = `${PICTURES}${name}/letters/new/`, list = [ [ 'mod/ikony_hd/save.hdi', savePicture(name) ] ];
    for (const f of fs.existsSync(letters) ? fs.readdirSync(letters).sort() : [])
        list.push([ 'mod/litery_hd/' + f, fs.readFileSync(letters + f) ]);
    const part = i => `${OUT}extra_${name}_${i}`;
    list.forEach(([, b ], i) => fs.writeFileSync(part(i), b));
    fs.writeFileSync(part('pieces.txt'), list.map(([, b ], i) => `0|${b.length}|${part(i)}\n`).join(''));
    fs.writeFileSync(part('index.txt'), list.map(([ to, b ]) => `file\t${b.length}\t${md5(b)}\t${to}\n`).join(''));
    fs.mkdirSync(EXTRAS, {recursive : true});
    execFileSync(OUT + 'compress.exe', [ part('pieces.txt'), part('index.txt'), `${EXTRAS}${name}.bin` ]);
    for (const i of [...list.keys(), 'pieces.txt', 'index.txt'])
        fs.unlinkSync(part(i));
    console.log(`extras\\${name}.bin`, fs.statSync(`${EXTRAS}${name}.bin`).size, list.map(l => l[0]).join(' '));
}

function build() {
    const rc = [ 'VERSIONS RCDATA "versions.txt"' ], lines = fs.readFileSync(LIST, 'utf8').split(/\r?\n/);
    if (lines[0] !== 'package\t' + packageSum())
        throw new Error('versions.txt is for another package, run node languages.js');
    for (const line of lines) {
        const [kind, name] = line.split('\t');
        if (kind !== 'exe')
            continue;
        const dll = name === 'polish' ? 'winmm_rys.dll' : `winmm_${name}.dll`;
        if (!fs.existsSync(ROOT + 'src/' + dll))
            throw new Error('no src\\' + dll);
        rc.push(`WINMM_${name} RCDATA "..\\\\src\\\\${dll}"`);
        if (name === 'polish' || name.startsWith('gog_'))
            continue;
        if (!fs.existsSync(`${EXTRAS}${name}.bin`))
            throw new Error(`no extras\\${name}.bin`);
        rc.push(`EXTRA_${name} RCDATA "extras\\\\${name}.bin"`);
    }
    fs.writeFileSync(OUT + 'versions.rc', rc.join('\r\n') + '\r\n');
}

if (process.argv[2] === 'build')
    build();
else {
    versions();
    names().filter(n => n !== 'polish').forEach(extras);
}
