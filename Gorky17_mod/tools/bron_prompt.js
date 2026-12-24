// node bron_prompt.js bronie.json - dopisuje prompty broni do PROMPTY.md i pozycje "Czeka na GLB" do CLAUDE.md
// wpis: {n:numer,t:nazwa,f:plik,g:model i tekstura,e:[elementy],z:zakazy PL,m:opis EN,d:zakazy EN}
const fs=require('fs'),D='C:/Users/Mario/Documents/gorky17_main_mod_folder/',W=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),q='```',m='## Ikony i portrety z menu';let t=fs.readFileSync(D+'PROMPTY.md','utf8');if(t.split(m).length!==2||W.some(w=>t.includes(`## Broń ${w.n}:`)))throw Error('naglowek');
const s=W.map(w=>`## Broń ${w.n}: ${w.t}

Załącznik: \`assets\\2_ikony\\wzor_${w.f}.png\` (z nowej ikony). Wynik: \`assets\\1_monsters\\${w.f}.glb\`. W grze: ${w.g}.

ChatGPT:

${q}
Przygotuj szczegółowy arkusz projektowy rekwizytu do gry komputerowej na podstawie załącznika.
Jeden obraz, 6 pól: górny rząd prawy bok, lewy bok, widok z góry; dolny rząd trzy ujęcia pod skosem: z przodu, z tyłu i z drugiej strony. Każde pole pokazuje ten sam, jeden przedmiot w tej samej skali, w całości.

[TWÓJ OPIS STYLU]

W załączniku przedmiot jest pokazany pod skosem. Zachowaj jego kształt i proporcje, ale na bocznych widokach narysuj go dokładnie z boku i idealnie poziomo, bez perspektywy.

Elementy, które muszą być:
${w.e.map((x,i)=>`${i+1}. ${x}`).join('\n')}

${w.z}
Przygaszone, ciemne kolory, matowe powierzchnie, równe oświetlenie, jednolite ciemnoszare tło, bez ramek.
${q}

Meshy:

${q}
${w.m} Simplify fine surface detail: clean readable shapes, muted dark colors, matte hand-painted late-1990s game look, not photorealistic. Do NOT: ${w.d}; do not make several objects; no glowing parts; no glossy or toy-like surfaces.
${q}

`).join('');
let L=fs.readFileSync(D+'CLAUDE.md','utf8').split('\n');const cr=L[0].endsWith('\r')?'\r':'';let n=-1;L.forEach((l,i)=>{if(/^- `assets\\1_monsters\\b\d+_/.test(l))n=i;});if(n<0)throw Error('lista');L.splice(n+1,0,...W.map(w=>`- \`assets\\1_monsters\\${w.f}.glb\`: ${w.t}, ${w.g}. Wzór: \`assets\\2_ikony\\wzor_${w.f}.png\`.${cr}`));
fs.writeFileSync(D+'PROMPTY.md',t.replace(m,()=>s+m));fs.writeFileSync(D+'CLAUDE.md',L.join('\n'));console.log('dopisane',W.length);
