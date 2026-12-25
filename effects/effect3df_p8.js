const fs = require('fs');
const s = fs.readFileSync(__dirname + '/../tools/g17tex.js', 'utf8');
const g = new Function('require', s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') +
                                      ';return {readPng,parse3df,encodeP8};')(require);
const [od, dsc, we, wy] = process.argv.slice(2);
fs.mkdirSync(wy, {recursive : true});
const fr =
    fs.readFileSync(dsc, 'utf8').split(/\r?\n/).filter(l => /\.3df$/i.test(l)).filter((v, i, a) => a.indexOf(v) === i);
fr.forEach((nm, n) => {
    const H = g.parse3df(fs.readFileSync(od + '/' + nm)),
          im = g.readPng(we + '/klatka' + String(n + 1).padStart(2, '0') + '.png');
    for (let i = 0; i < im.rgb.length; i++)
        im.rgb[i] = Math.round(Math.max(0, (im.rgb[i] / 255 - .03) / .97) * 255);
    fs.writeFileSync(wy + '/' + nm, g.encodeP8(im, H));
});
console.log('gotowe', fr.length);
