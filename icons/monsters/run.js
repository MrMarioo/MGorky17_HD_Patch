// node run.js SCRIPT.js JOBS [icon ...] : runs the script once per icon, JOBS at a time, retrying when node crashes.
// Write ~ for a space in an icon name. Start it with `start /low /affinity FFFFFF3F`: the children inherit both.
'use strict';
const {spawn} = require('child_process');
const [script, jobs, ...given] = process.argv.slice(2), names = given.map(n => n.replace(/~/g, ' '));
const list = names.length ? names : Object.keys(require('./settings.js').models);
let failed = 0;

function run(icon, attempt) {
    return new Promise(done => {
        let text = '';
        const p = spawn(process.execPath, [ script, icon ], {cwd : __dirname});
        p.stdout.on('data', d => text += d);
        p.stderr.on('data', d => text += d);
        p.on('close', code => {
            if (code === 0 || attempt === 4) {
                if (code)
                    failed++;
                process.stdout.write(code ? `${icon} FAILED ${code}\n${text}` : text);
                done();
            } else
                run(icon, attempt + 1).then(done);
        });
    });
}

async function worker() {
    while (list.length)
        await run(list.shift(), 1);
}

Promise.all(Array.from({length : +jobs}, worker)).then(() => process.exit(failed ? 1 : 0));
