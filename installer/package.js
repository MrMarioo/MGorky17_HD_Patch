// node package.js: collects the mod files and writes the input of compress.exe in installer\out. GAME = folder with the original Polish files.
// node package.js list: writes installer\package.txt, the tracked list with the checksum of out\package.bin
// node package.js check: out\package.bin has to be the one from package.txt
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..').replace(/\\/g, '/') + '/', OUT = __dirname + '/out/';
const GAME = (process.env.GAME || ROOT + 'game_tests/languages/polish').replace(/\\/g, '/') + '/';

// gorky17.exe from Steam, and the same file with the Large Address Aware flag
const EXE = [ '1fe92a479dbc2cda38214f2e3f4e9952', '8ab7e251d25151f6c99c973523540e24' ];

// target folder, source folder, names
const FOLDERS = [
    [ 'mod/ikony_hd', 'icons/hd/hdi', /\.hdi$/], [ 'mod/ikony_hd', 'icons/monsters/hdi', /\.hdi$/],
    [ 'mod/ikony_hd', 'icons/panel/hdi', /\.hdi$/], [ 'mod/ikony_hd', 'icons/cursor', /^mouse\.hdi$/],
    [ 'mod/litery_hd', 'icons/letters/new', /\.3df$/], [ 'mod/swiatlo', 'lighting/gpu', /^\d\d_.*\.g17l$/],
    [ 'mod/swiatlo', 'lighting/hd_backgrounds/g17h', /^\d\d_.*\.g17h$/]
];

// target file, source file, the file of the player it is made from
const ARCHIVES = [
    [ 'mod/dat/common/other.dat', 'packs/other_US_2K_modele.dat', 'dat/common/other.dat' ],
    [ 'mod/dat/common/sprite.dat', 'packs/sprite_nowe_potwory.dat', 'dat/common/sprite.dat' ],
    [ 'mod/dat/common/sprite.kdt', 'packs/sprite_nowe_potwory.dat', 'dat/common/sprite.kdt' ]
];

const md5 = b => crypto.createHash('md5').update(b).digest('hex');
const index = [], pieces = [], list = [];

function packageLine() {
    const h = crypto.createHash('md5'), fd = fs.openSync(OUT + 'package.bin', 'r'), b = Buffer.alloc(1 << 24);
    let n, size = 0;
    for (; (n = fs.readSync(fd, b, 0, b.length)); size += n)
        h.update(b.subarray(0, n));
    fs.closeSync(fd);
    return `${h.digest('hex')} ${size} package.bin`;
}

if (process.argv[2] === 'list') {
    fs.writeFileSync(__dirname + '/package.txt', packageLine() + '\n' + fs.readFileSync(OUT + 'files.txt', 'utf8'));
    process.exit();
}
if (process.argv[2] === 'check') {
    const want = fs.readFileSync(__dirname + '/package.txt', 'utf8').split(/\r?\n/)[0];
    if (!fs.existsSync(OUT + 'package.bin') || packageLine() !== want) {
        console.log('out\\package.bin is missing or different from package.txt');
        process.exit(1);
    }
    process.exit();
}

function entries(b) {
    const m = new Map();
    for (let i = 0; i < b.readUInt32LE(0); i++) {
        const r = b.subarray(32 + i * 128, 160 + i * 128);
        m.set(r.toString('latin1', 16).replace(/\0.*$/s, '').toLowerCase(),
            {at : r.readUInt32LE(0), size : r.readUInt32LE(4)});
    }
    return m;
}

// Everything the player already has is copied from their own archive, the package keeps only the rest.
function archive(target, source, original) {
    const a = fs.readFileSync(GAME + original), b = fs.readFileSync(ROOT + source), old = entries(a), parts = [];
    let end = 0;
    for (const [name, e] of [...entries(b)].sort((x, y) => x[1].at - y[1].at)) {
        const o = old.get(name);
        if (!o || o.size !== e.size || !e.size ||
            !a.subarray(o.at, o.at + o.size).equals(b.subarray(e.at, e.at + e.size)))
            continue;
        if (e.at > end)
            parts.push([ 'new', end, e.at - end ]);
        parts.push([ 'old', o.at, o.size ]);
        end = e.at + e.size;
    }
    if (end < b.length)
        parts.push([ 'new', end, b.length - end ]);
    index.push([ 'build', b.length, md5(b), target, a.length, md5(a), original, parts.length ].join('\t'));
    for (const [kind, at, size] of parts) {
        index.push([ kind, at, size ].join('\t'));
        if (kind === 'new')
            pieces.push([ at, size, ROOT + source ].join('|'));
    }
    list.push(`${md5(b)} ${b.length} ${target}`);
}

fs.mkdirSync(OUT, {recursive : true});
index.push([ 'exe', ...EXE ].join('\t'));
const seen = new Set();
for (const [target, source, names] of FOLDERS)
    for (const f of fs.readdirSync(ROOT + source).filter(f => names.test(f)).sort()) {
        const to = target + '/' + f, own = source === 'icons/panel/hdi' && f === 'mouse.hdi';
        if (own)
            continue;
        if (seen.has(to))
            throw new Error('two sources of ' + to);
        seen.add(to);
        const b = fs.readFileSync(ROOT + source + '/' + f);
        index.push([ 'file', b.length, md5(b), to ].join('\t'));
        pieces.push([ 0, b.length, ROOT + source + '/' + f ].join('|'));
        list.push(`${md5(b)} ${b.length} ${to}`);
    }
for (const a of ARCHIVES)
    archive(...a);
fs.writeFileSync(OUT + 'index.txt', index.join('\n') + '\n');
fs.writeFileSync(OUT + 'pieces.txt', pieces.join('\n') + '\n');
fs.writeFileSync(OUT + 'files.txt', list.join('\n') + '\n');
console.log(`${list.length} files, ${pieces.length} pieces`);
