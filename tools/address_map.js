// node address_map.js polish.exe other.exe out.txt: finds the game addresses of the patch in another build of gorky17.exe.
// Both files are disassembled and aligned instruction by instruction with the addresses masked. Needs objdump and diff in PATH.
// Everything that is not certain is printed as CHECK and left out of the file, translate_addresses.js then refuses to build.
const fs = require('fs'), path = require('path'), os = require('os');
const {execFileSync, spawnSync} = require('child_process');
const {ROOT, sources, replaceAddresses} = require('./patch_sources.js');
const [polish, other, out] = process.argv.slice(2);
const MASK = /0x[4-9][0-9a-f]{5}\b/g, CODE_END = 0x508000;

function disassemble(exe) {
    const s = execFileSync('objdump', [ '-d', '-M', 'intel', '--no-show-raw-insn', '-j', '.text', exe ],
        {maxBuffer : 1 << 28, encoding : 'latin1'});
    const r = [];
    for (const m of s.matchAll(/^ +([0-9a-f]+):\t(.*?)\s*$/gm))
        r.push({at : parseInt(m[1], 16), text : m[2], masked : m[2].replace(MASK, 'ADR')});
    r.forEach((e, i) => e.size = (r[i + 1] || {at : e.at + 1}).at - e.at);
    return r;
}

function stamp(exe) {
    const b = fs.readFileSync(exe);
    return b.readUInt32LE(b.readUInt32LE(60) + 8).toString(16).toUpperCase().padStart(8, '0');
}

function align(A, B) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'g17map')), files = [ 'a', 'b' ].map(x => path.join(dir, x));
    [A, B].forEach((x, i) => fs.writeFileSync(files[i], x.map(e => e.masked).join('\n') + '\n'));
    const d = spawnSync('diff', [ '--speed-large-files', ...files ], {maxBuffer : 1 << 28, encoding : 'latin1'}).stdout;
    fs.rmSync(dir, {recursive : true});
    const pair = new Int32Array(A.length).fill(-1);
    let i = 0, j = 0;
    const same = (ei, ej) => {
        while (i < ei && j < ej)
            pair[i++] = j++;
    };
    for (const m of d.matchAll(/^(\d+)(?:,(\d+))?([acd])(\d+)(?:,(\d+))?\r?$/gm)) {
        const a1 = +m[1], a2 = +(m[2] || a1), b1 = +m[4], b2 = +(m[5] || b1);
        same(m[3] === 'a' ? a1 : a1 - 1, m[3] === 'd' ? b1 : b1 - 1);
        i = m[3] === 'a' ? a1 : a2;
        j = m[3] === 'd' ? b1 : b2;
    }
    same(A.length, B.length);
    return pair;
}

const A = disassemble(polish), B = disassemble(other), pair = align(A, B);
const start = new Map(A.map((e, i) => [e.at, i])), votes = new Map();
A.forEach((e, i) => {
    if (pair[i] < 0)
        return;
    const a = e.text.match(MASK) || [], b = B[pair[i]].text.match(MASK) || [];
    a.forEach((x, k) => {
        const from = parseInt(x, 16), to = parseInt(b[k], 16);
        if (!votes.has(from))
            votes.set(from, new Map());
        votes.get(from).set(to, (votes.get(from).get(to) || 0) + 1);
    });
});

function voted(a) {
    const v = [...votes.get(a) || [] ].sort((x, y) => y[1] - x[1]);
    return v.length && (v.length === 1 || v[0][1] >= 4 * v[1][1]) ? {to : v[0][0], count : v[0][1], all : v} : null;
}

// Position in the code: the same instruction, and the same ones around it.
function code(a) {
    let from = a;
    while (from > a - 15 && !start.has(from))
        from--;
    const i = start.get(from);
    if (i === undefined || pair[i] < 0)
        return null;
    let after = 0, before = 0;
    while (pair[i + after] === pair[i] + after && after < 12)
        after++;
    while (before < 12 && i - before - 1 >= 0 && pair[i - before - 1] === pair[i] - before - 1)
        before++;
    return {to : B[pair[i]].at + a - from, after, before, whole : A[i].size === B[pair[i]].size, inside : a !== from};
}

const wanted = new Map();
for (const f of sources()) {
    const text = fs.readFileSync(ROOT + f, 'latin1');
    replaceAddresses(text, (a, at) => {
        if (!wanted.has(a))
            wanted.set(a, f + ':' + text.slice(0, at).split('\n').length);
    });
}

const lines = [], check = [];
for (const [a, where] of [...wanted].sort((x, y) => x[0] - y[0])) {
    const h = a.toString(16).toUpperCase(), v = voted(a), c = a < CODE_END ? code(a) : null;
    let to, why;
    if (c) {
        to = c.to;
        if (!c.whole || c.after < 4)
            why = `only ${c.after} equal instructions after, ${c.before} before`;
        if (v && v.to !== to)
            why = `position gives ${to.toString(16)}, references give ${v.to.toString(16)}`;
    } else if (v) {
        to = v.to;
        if (v.all.length > 1 || a < CODE_END)
            why = 'references: ' + v.all.map(x => x[0].toString(16) + ' x' + x[1]).join(', ');
    } else
        why = 'no equal instruction or reference';
    if (why)
        check.push(`CHECK ${h} ${where}: ${why}`);
    else
        lines.push(`${h} ${to.toString(16).toUpperCase()}`);
}
if (out)
    fs.writeFileSync(
        out, `# made by address_map.js\nstamp ${stamp(polish)} ${stamp(other)}\n` + lines.join('\n') + '\n');
console.log(`${wanted.size} addresses, ${lines.length} certain, ${check.length} to check, equal instructions ${
    pair.filter(x => x >= 0).length} of ${A.length}`);
console.log(check.join('\n'));

if (process.env.LAYOUT) {
    let last;
    for (const a of [...votes.keys()].filter(a => a >= CODE_END).sort((x, y) => x - y)) {
        const v = voted(a);
        if (!v || v.count < 2 || v.to - a === last)
            continue;
        last = v.to - a;
        console.log(`from ${a.toString(16)} shift ${last.toString(16)}`);
    }
}
