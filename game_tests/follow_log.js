const fs = require('fs'), {execFile} = require('child_process'), L = 'D:/Steam/steamapps/common/Gorky 17/g17mod.log';
let pos = fs.existsSync(L) ? fs.statSync(L).size : 0, rest = '', run = null, ik = 0, seen = new Set(), miss = 0;
const say = s => process.stdout.write(s + '\n');
setInterval(() => {
    let s;
    try {
        s = fs.statSync(L).size;
    } catch {
        return;
    }
    if (s < pos) {
        pos = 0;
        rest = '';
        ik = 0;
        seen.clear();
        say('nowy log');
    }
    if (s > pos) {
        try {
            const h = fs.openSync(L, 'r'), b = Buffer.alloc(s - pos);
            fs.readSync(h, b, 0, b.length, pos);
            fs.closeSync(h);
            pos = s;
            const a = (rest + b.toString('latin1')).split(/\r?\n/);
            rest = a.pop();
            for (const l of a) {
                if (/CRASH|exception|PANEL:|patch panel|IKONY:.*(blad|wylacz|nie |rozn|hr 8|hr 0x8)/i.test(l))
                    say(l.slice(0, 300));
                else if (/IKONY|ikony-/.test(l)) {
                    if (ik++ < 14)
                        say(l.slice(0, 220));
                } else {
                    const m = l.match(/Loading model: gfx_3d\\(.+)\.msh/i);
                    if (m && !seen.has(m[1])) {
                        seen.add(m[1]);
                        if (/garcia|hound|squeak|sting|hornet|incub|sfinks|judge|pill|singing|bazo|flam|liquid|rocket|gun|riff/i
                                .test(m[1]))
                            say('model: ' + m[1]);
                    }
                }
            }
        } catch (e) {
        }
    }
}, 1000);
setInterval(() => execFile('tasklist', [ '/FI', 'IMAGENAME eq gorky17.exe', '/NH' ], (e, o) => {
    if (e)
        return;
    const r = /gorky17/i.test(o);
    if (r && run !== true) {
        run = true;
        miss = 0;
        say('GRA URUCHOMIONA');
    } else if (!r && run === true && ++miss > 1) {
        say('GRA ZAMKNIETA');
        process.exit(0);
    } else if (!r && run === null)
        run = false;
}), 4000);
