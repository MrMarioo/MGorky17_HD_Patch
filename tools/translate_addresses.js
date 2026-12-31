// node translate_addresses.js VERSION FOLDER: writes the source of winmm.dll for another build of gorky17.exe into FOLDER.
// src\versions\VERSION_map.txt comes from address_map.js, src\versions\VERSION.txt has the rest by hand: "define NAME value" for
// game_version.h and "POLISH OTHER" address pairs. An address missing in both stops the build.
// "addresses OTHER" takes both files of that version, "text OTHER" its text and the size of its archive (the Polish ones are in
// game_version.h), for a build that shares the exe with one version and the archives with another.
const fs = require('fs'), path = require('path');
const {ROOT, sources, replaceAddresses} = require('./patch_sources.js');
const [version, out] = process.argv.slice(2);
const map = new Map(), defines = new Map(), missing = [];

const file = f => `${ROOT}src/versions/${f}.txt`;
const lines = f => fs.existsSync(file(f)) ? fs.readFileSync(file(f), 'latin1').split(/\r?\n/) : [];
const TEXT = /^GV_(T_\w+|PACK)$/;

function text(other) {
    for (const name of [...defines.keys()].filter(n => TEXT.test(n)))
        defines.delete(name);
    for (const w of lines(other).map(l => l.split(' ')))
        if (w[0] === 'define' && TEXT.test(w[1]))
            defines.set(w[1], w.slice(2).join(' '));
}

function read(v) {
    if (!fs.existsSync(file(v)))
        throw new Error('no ' + file(v));
    for (const line of [...lines(v + '_map'), ...lines(v)]) {
        const w = line.split(' ');
        if (w[0] === 'stamp')
            defines.set('GV_STAMP', '0x' + w[2]);
        else if (w[0] === 'define')
            defines.set(w[1], w.slice(2).join(' '));
        else if (w[0] === 'addresses')
            read(w[1]);
        else if (w[0] === 'text')
            text(w[1]);
        else if (/^[0-9A-F]{6} [0-9A-F]{6}$/.test(line))
            map.set(parseInt(w[0], 16), parseInt(w[1], 16));
        else if (line && line[0] !== '#')
            throw new Error(`${v}: ${line}`);
    }
}

read(version);

fs.rmSync(out, {recursive : true, force : true});
for (const f of sources()) {
    let text = fs.readFileSync(ROOT + f, 'latin1');
    if (f === 'src/game_version.h')
        for (const [name, value] of defines) {
            const line = new RegExp(`^(#define ${name} )("[^"]*"|\\S+)`, 'm');
            if (!line.test(text))
                throw new Error('game_version.h has no ' + name);
            text = text.replace(line, (all, start) => start + value);
        }
    else
        text = replaceAddresses(text, (a, at) => {
            if (!map.has(a))
                missing.push(`${f}:${text.slice(0, at).split('\n').length} ${a.toString(16).toUpperCase()}`);
            return map.get(a);
        });
    fs.mkdirSync(path.dirname(path.join(out, f)), {recursive : true});
    fs.writeFileSync(path.join(out, f), text, 'latin1');
}
if (missing.length) {
    fs.rmSync(out, {recursive : true, force : true});
    console.log(`No address for ${version}:\n${missing.join('\n')}`);
    process.exit(1);
}
fs.copyFileSync(ROOT + 'src/winmm.def', path.join(out, 'src/winmm.def'));
