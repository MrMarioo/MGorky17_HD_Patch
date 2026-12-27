// node base.js in.glb out.mb TRIANGLES : the Meshy model laid on its back at the size of the original (head to -z, face to +y), as one closed skin thinned for the next steps; a vertex keeps one of its texture places
const {MeshoptSimplifier : MS} = require('../../tools/node_modules/meshoptimizer');
const {loadGlb, saveMb, compact, weld, edges, normals, layDown} = require('./mesh.js');
const [input, output, count] = process.argv.slice(2);
(async () => {
    await MS.ready;
    MS.useExperimentalFeatures = true;
    const m = loadGlb(input);
    layDown(m.P);
    const W = weld(m.P), I = m.I.map(v => W[v]);
    console.log('wczytane trojkaty', I.length / 3, 'krawedzie bez pary', edges(I).open);
    const [R, error] =
        MS.simplifyWithAttributes(I, m.P, 3, normals(m.P, I), 3, [ .1, .1, .1 ], null, count * 3, .01, []);
    const r = compact({...m, I : R});
    console.log('po uproszczeniu', r.I.length / 3, 'blad', error.toFixed(5), 'krawedzie bez pary', edges(r.I).open);
    saveMb(output, r);
})();
