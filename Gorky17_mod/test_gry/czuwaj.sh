#!/bin/bash
# czuwaj.sh - czeka na uruchomienie gry, wtedy robi zrzuty (zrzuty.ps1, tylko gdy gra na wierzchu) i wypisuje wazne wpisy logu
T=/c/Users/Mario/Documents/Gorky17_mod/test_gry; G="/d/Steam/steamapps/common/Gorky 17"
while true; do
  until tasklist 2>/dev/null | grep -qai gorky17; do sleep 2; done
  echo "GRA URUCHOMIONA $(date +%T)"; mkdir -p "$T/zrzuty"
  powershell -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "$T/zrzuty.ps1")" > /dev/null 2>&1 &
  sleep 3
  node -e "
const fs=require('fs'),f=process.argv[1];let pos=0,last5=0;
const t=setInterval(()=>{let s;try{s=fs.statSync(f)}catch{return}if(s.size<pos)pos=0;if(s.size===pos)return;const fd=fs.openSync(f,'r'),b=Buffer.alloc(s.size-pos);fs.readSync(fd,b,0,b.length,pos);fs.closeSync(fd);pos=s.size;
 for(const l of b.toString('latin1').split('\n')){if(/CRASH|WYLACZONE|SKIPPED|domyslne cienie|cienie postaci z|wczytane .*g17l|bez pliku|lampy dla postaci|SIATKA|HDTLO: [^5]|zapisana klatka|otoczenie modeli|BLYSK|SIATKA|LUSKI/.test(l))console.log(l.slice(0,220));else if(/SWIATLO: 5 s/.test(l)&&Date.now()-last5>30000){last5=Date.now();console.log(l.slice(0,220));}}},1000);
setInterval(()=>{try{require('child_process').execSync('tasklist | findstr /i gorky17',{stdio:'ignore'})}catch{console.log('GRA ZAMKNIETA');process.exit(0)}},3000);" "$G/g17mod.log"
  wait; echo "zrzuty: $(ls "$T/zrzuty" | wc -l) plikow w test_gry\\zrzuty"
done
