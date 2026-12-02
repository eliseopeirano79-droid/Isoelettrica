/* node tools/verifica-materiali-eco.cjs [fixture.json]
   Verifica indipendente dei materiali su tagli triangolari, in centimetri. */
'use strict';
const fs=require('node:fs');
const E=require('../eco.js'),V=require('../ecocardio/volume.js'),carica=require('./leggi-glb-eco.cjs');
const M=carica('heart-eco.glb'),G=E.reperi(M);
E.correggiSetto(M,G);G.V=E.valvole(M,G);G.Tr=E.torace(G);
G.ossa=carica('torace-eco.glb').filter(m=>['osso','cartilagine'].includes(m.layer));
const cm=G.Tr.cm, volume=V.costruisci(M,.08*cm),apice=E.assi(G).apE;
const dirs=[.17,.71,1.19,1.88,2.55].map(a=>[Math.cos(a),Math.sin(a)]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function classeRaggio(x,y,archi,[dx,dy]){
  const hits=[];
  for(const [a,b,c,d] of archi){
    const da=(b-y)*dx-(a-x)*dy,db=(d-y)*dx-(c-x)*dy;
    if((da>0)===(db>0))continue;
    const t=da/(da-db);
    hits.push((a+t*(c-a)-x)*dx+(b+t*(d-b)-y)*dy);
  }
  hits.sort((a,b)=>a-b);
  const z=hits.filter((v,i)=>!i || v-hits[i-1]>1e-5);
  if(z.length%2)return -1;
  const sinistra=z.filter(v=>v<0).length,destra=z.length-sinistra;
  if(sinistra%2)return V.PARETE;
  return sinistra>=2 && destra>=2?V.SANGUE:V.ESTERNO;
}
function distanza2(x,y,archi){
  let min=Infinity;
  for(const [a,b,c,d] of archi){
    const ux=c-a,uy=d-b,t=Math.min(1,Math.max(0,((x-a)*ux+(y-b)*uy)/(ux*ux+uy*uy||1)));
    min=Math.min(min,(x-a-t*ux)**2+(y-b-t*uy)**2);
  }
  return min;
}
const fixture=[],totali={parete:0,libero:0,discordanti:0},gradi=Math.PI/180;
const browser=new Set(['a4c','plax','psax-pm','sub','sub-vci','rv-out','supra']);
for(const vista of E.VISTE)for(const [fan,rock,rot] of [[0,0,0],[-16,6,8],[17,-8,-12]]){
  const P=E.orienta3(E.piano(G,vista.id),rot*gradi,fan*gradi,rock*gradi);
  function proietta(p){const d=p.map((v,i)=>v-P.o[i]);return [dot(d,P.u)/cm,dot(d,P.d)/cm];}
  const pareti=[],aorta=[],papillari=[];
  for(const m of M){
    if(!['mio','atrio','vaso','pap'].includes(m.tipo))continue;
    const lista=m.tipo==='pap'?papillari:V.superficieAortica(m.nome)?aorta:pareti;
    for(const ch of E.taglia(m,P.o,P.n)){
      const punti=[];
      for(let j=0;j<ch.p.length;j+=3)punti.push(proietta(ch.p.subarray(j,j+3)));
      if(ch.chiusa)punti.push(punti[0]);
      for(let j=1;j<punti.length;j++)lista.push([...punti[j-1],...punti[j]]);
    }
  }
  const tutti=[...pareti,...aorta,...papillari],punti=[];
  for(let y=1.91;y<20;y+=.36)for(let x=-9.03;x<9;x+=.34){
    if(Math.abs(x)>y*.9)continue;
    const dist=distanza2(x,y,tutti);
    if(dist<.13**2 || dist>1.3**2)continue;
    const voti=archi=>dirs.map(d=>classeRaggio(x,y,archi,d)).filter(v=>v>=0);
    const cuore=voti(pareti);
    if(cuore.length<4 || voti(aorta).includes(V.PARETE) || voti(papillari).includes(V.PARETE))continue;
    let classe;
    if(cuore.every(v=>v===V.PARETE))classe=V.PARETE;
    else if(!cuore.includes(V.PARETE) && cuore.filter(v=>v===V.SANGUE).length>=4)classe=V.SANGUE;
    else continue;
    const p=P.o.map((v,i)=>v+cm*(x*P.u[i]+y*P.d[i]));
    const solido=classe===V.PARETE;
    totali[solido?'parete':'libero']++;
    if((volume.campiona(...p)===V.PARETE)!==solido)totali.discordanti++;
    const lontanoDaLembi=G.V.every(v=>Math.hypot(...p.map((a,i)=>a-v.c[i]))>1.45*v.r);
    if(lontanoDaLembi && Math.abs(x)<y*.78)punti.push([+x.toFixed(2),+y.toFixed(2),classe]);
  }
  if(browser.has(vista.id)){
    const count=[0,0,0],seen=[0,0,0];
    for(const p of punti)count[p[2]]++;
    const points=punti.filter(p=>(seen[p[2]]++ % Math.max(1,Math.ceil(count[p[2]]/65)))===0);
    fixture.push({id:vista.id,fan,rock,rot,ap:proietta(apice),points});
  }
}
console.log(JSON.stringify(totali));
if(process.argv[2])fs.writeFileSync(process.argv[2],'[\n'+fixture.map(r=>'  '+JSON.stringify(r)).join(',\n')+'\n]\n');
if(totali.discordanti)process.exitCode=1;
