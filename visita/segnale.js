/* Coordinate sviluppate del torace (x crescente verso la sinistra del paziente).
 * I centri sono indipendenti dai gesti. Un punto viene classificato SOLO su copia
 * al momento di registrare. Unità di disegno, non millimetri di cute. */
(function(root){
'use strict';
const sites=['RA','LA','RL','LL','V1','V2','V3','V4','V5','V6'];
const names=['I','II','III','aVR','aVL','aVF',...sites.slice(4)];
const iec=['R','L','N','F','C1','C2','C3','C4','C5','C6'];
const colors=[
 ['#e75553','#ffd24e','#111725','#58b381','#e75553','#ffd24e','#58b381','#a77552','#171e2b','#a381ee'],
 ['#fff','#141926','#60b787','#e75553','#e75553','#ffd24e','#58b381','#438fd9','#f18c41','#a381ee']
];
const centres=[[94,208],[906,208],[94,525],[906,525],[450,325],[530,325],[570,357],[610,389],[687,389],[758,389]];
const refs=['Avambraccio destro','Avambraccio sinistro','Gamba destra · neutro','Gamba sinistra','IV spazio, margine sternale destro','IV spazio, margine sternale sinistro','A metà fra V2 e V4','V spazio, emiclaveare sinistra','Ascellare anteriore a livello di V4','Ascellare media a livello di V4'];
const clean=()=>centres.map(([x,y],wire)=>({x,y,wire,contact:'ok'}));
const dist=(a,b)=>Math.hypot(a.x-b[0],a.y-b[1]);
function connect(pads,index,wire){
 const old=pads.find(p=>p.wire===wire);
 if(old) old.wire=pads[index].wire;
 pads[index].wire=wire;
}
function locate(p){
 const d=centres.map((c,i)=>i<4?Math.hypot((p.x-c[0])*.65,(p.y-c[1])*.24):dist(p,c));
 const i=d.indexOf(Math.min(...d)),tol=p.pen?23:27;
 if(i<4 && d[i]<38) return {i,type:'sede'};
 if(i>=4 && d[i]<=tol) return {i,type:d[i]<=16?'sede':'variante'};
 if(Math.abs(p.x-450)<30||Math.abs(p.x-530)<30){
   if(p.y<325-tol && p.y>165) return {i:p.x<490?4:5,type:'alta'};
 }
 return {i:-1,type:'fuori'};
}
function inspect(pads){
 const issue=[], map=sites.map((s,w)=>{
  const p=pads.find(a=>a.wire===w);
  if(!p||p.contact==='off'){issue.push(s+' · circuito aperto');return {i:-1,type:'assente'};}
  const loc=locate(p);
  if(loc.i!==w||loc.type==='alta') issue.push(s+' → '+(sites[loc.i]||'sede non modellata')+(loc.type==='alta'?' alta':''));
  if(p.contact==='debole') issue.push(s+' · contatto instabile');
  return {...loc,weak:p.contact==='debole'};
 });
 return {map,issue};
}
const fs=500, length=fs*10;
function source(app,ecg,seed){
 const sc=app.byId[ecg[0]];
 if(!sc||ecg[0]==='inv-braccia') throw Error('Sorgente non basale');
 const cfg=app.configura(sc,Object.assign(app.defaultParams(sc),ecg[1]||{}));
 return new app.Stream({...cfg,artefatti:null,noise:0},seed);
}
function freeze(stream,t){
 stream.ensure(t+10000);
 const leads=names.map(()=>new Float64Array(length)),vec=[0,0,0],out=[];
 for(let j=0;j<length;j++){
  const at=t+j*1000/fs;
  stream.vec(at,vec); stream.leads(at,vec,out);
  for(let k=0;k<12;k++)leads[k][j]=out[k];
 }
 const events=stream.ev.filter(e=>e.t>=t-2200&&e.t<t+12000).map(e=>({t:e.t-t,kind:e.kind,meta:{rr:e.meta.rr,w:e.meta.w,qt:e.meta.qt,type:e.meta.type,pr:e.meta.pr}}));
 return {leads,events,t,np:Array.from(stream.np)};
}
/* Gauge RA=0. I potenziali cutanei precordiali sono riferiti a Wilson.
 * Invertendo attivi e precordiali si ricalcola anche Wilson. RL non è un
 * ingresso di misura. Per gli scambi con RL non si postula RL=LL. */
function disturbance(t,k){
 return (.22*Math.sin(.046*t+k)+.14*Math.sin(.31*t))*Math.max(0,Math.sin(.003*t+k));
}
function noiseModel(seg,art){
 return {cfg:{artefatti:{rete:art.rete?.10:0,deriva:art.deriva?.13:0,tremore:art.tremore?.17:0}},np:seg.np};
}
function acquire(seg,pads,art={},engine=root.ECG){
 const {map,issue}=inspect(pads);
 const unavailable=new Set(), output=names.map(()=>new Float64Array(length));
 const aux=noiseModel(seg,art);
 const neutral=map[2].i===2, badNeutral=!neutral&&map[2].type!=='assente';
 const noisy=art.rete||art.deriva||art.tremore;
 const raw=[], skin=[], wire=[];
 if(badNeutral||map.some((m,k)=>m.i===2&&k!==2))issue.push('Scambio con il neutro fuori modello');
 for(let j=0;j<length;j++){
  const t=seg.t+j*1000/fs;
  for(let k=0;k<12;k++)raw[k]=seg.leads[k][j];
  if(noisy)engine.Stream.prototype.artefattiLead.call(aux,t,raw);
  const W=(raw[0]+raw[1])/3;
  skin[0]=0;skin[1]=raw[0];skin[2]=NaN;skin[3]=raw[1];
  for(let k=4;k<10;k++)skin[k]=raw[k+2]+W;
  for(let k=0;k<10;k++){
   const m=map[k];
   let u=m.i<0?NaN:skin[m.i];
   if(m.type==='alta')u=W+(m.i===4?.55*raw[6]-.06:.60*raw[7]-.05);
   if(m.weak||art.movimento&&k===1)u+=disturbance(t,k);
   wire[k]=u;
  }
  const [r,l,,f]=wire, w=(r+l+f)/3;
  output[0][j]=l-r;output[1][j]=f-r;output[2][j]=f-l;
  output[3][j]=r-(l+f)/2;output[4][j]=l-(r+f)/2;output[5][j]=f-(l+r)/2;
  for(let k=6;k<12;k++)output[k][j]=wire[k-2]-w;
 }
 for(let k=0;k<12;k++)if(!neutral||!Number.isFinite(output[k][0])){output[k]=null;unavailable.add(names[k]);}
 const technical=map.some(m=>m.type==='assente'||m.weak);
 const limit=map.some(m=>m.type==='fuori')||badNeutral||map.some((m,k)=>k!==2&&m.i===2);
 return {leads:output,unavailable:[...unavailable],technical,limit,issue,map,repeat:!!issue.length||!!noisy||!!art.movimento};
}
function correction(pads,wire){
 const p=structuredClone(pads),target=p.findIndex(a=>locate(a).i===wire);
 if(target<0) return null;
 connect(p,target,wire);return p;
}
const api={fs,names,sites,iec,colors,centres,refs,clean,connect,locate,source,freeze,acquire,correction,disturbance,noiseModel};
if(typeof module!=='undefined') module.exports=api;else root.VisitaECG=api;
})(globalThis);
