/* Proiezioni didattiche dal dipolo nativo. Nessuna ricostruzione da ECG
   standard, nessuna estrapolazione di componenti locali sul dorso. */
(function(root){
'use strict';
const E=root.VisitaECG||(typeof require==='function'&&require('./segnale.js'));
const modes={
 posteriori:{names:['V7','V8','V9'],slots:[9,10,11],centres:[[230,389],[332,389],[430,389]],angles:[-25,-48,-72],gain:[.85,.73,.60],landmarks:'Ascellare posteriore, linea medioscapolare e paravertebrale sinistra allo stesso livello di V6.'},
 destre:{names:['V3R','V4R'],slots:[8,9],centres:[[410,357],[370,389]],angles:[105,120],gain:[1.65,1.6],landmarks:'V4R nel quinto spazio sulla linea emiclaveare destra. V3R fra il margine parasternale destro e V4R.'},
 alte:{names:['V1 alta','V2 alta'],slots:[6,7],centres:[[450,261],[530,261]],landmarks:'Sedi parasternali alte intenzionali. Qui si esercita il terzo spazio.'}
};
function begin(kind){return {kind,names:modes[kind].names,pads:[]};}
function acquire(stream,start,trial,engine=root.ECG){
 const {kind,pads,mount,art}=trial,m=modes[kind];
 if(!m||typeof stream.vec!=='function'||typeof stream.amp!=='number')throw Error('Servono i vettori della sorgente sintetica.');
 const seg=E.freeze(stream,start),rec=E.acquire(seg,mount,art,engine);
 const labels=E.names.slice(),vec=[],series=[],reasons=[];
 // Un montaggio non definito agli arti non consente di usare il modello
 // semplificato di Wilson. Le permutazioni di R,L,F ne conservano la media.
 const ref=rec.map.slice(0,4);
 const valid=ref[2].i===2&&new Set(ref.map(p=>p.i)).size===4&&ref.every(p=>p.i>=0&&p.i<4);
 const angular=m.angles?.map((ang,i)=>[Math.cos(ang*Math.PI/180)*m.gain[i],Math.sin(ang*Math.PI/180)*m.gain[i]]);
 const weak=[],noise=new Float64Array(12),aux=E.noiseModel(seg,art);
 const fields=m.centres.map((_,i)=>{
  const p=pads[i],wire=m.slots[i]-2;
  labels[m.slots[i]]=m.names[i];
  const site=p?m.centres.findIndex(([u,v])=>Math.hypot(u-p.x,v-p.y)<=30):-1;
  const connected=mount.find(a=>a.wire===wire);
  weak[i]=connected?.contact==='debole';
  if(!valid||!connected||connected.contact==='off'||site<0){
   reasons.push(!valid?'Riferimento degli arti non modellato':!connected||connected.contact==='off'?'Collegamento insufficiente':'Sede fuori modello');
   series.push(null);return -1;
  }
  reasons.push([site!==i?'Sede di '+m.names[site]:'',weak[i]?'Contatto instabile':''].filter(Boolean).join(' · '));series.push(new Float64Array(10*E.fs));return site;
 });
 for(let j=0;j<E.fs*10;j++){
  const t=start+j*1000/E.fs;
  if(angular)stream.vec(t,vec);
  // Solo il residuo dei disturbi sulle nuove posizioni. Le altre nove
  // o dieci derivazioni rimangono i campioni già acquisiti dalla macchina.
  if(art.rete||art.tremore||art.deriva){
   noise.fill(0);engine.Stream.prototype.artefattiLead.call(aux,t,noise);
  }
  let drift=0;
  for(const k of [0,1,3])if(ref[k].weak||art.movimento&&k===1)drift+=E.disturbance(t,k)/3;
  fields.forEach((site,i)=>{
   if(site<0)return;
   if(angular){
    const [x,z]=angular[site];series[i][j]=(x*vec[0]+z*vec[2])*stream.amp;
   }else series[i][j]=site===0?.55*seg.leads[6][j]-.06:.60*seg.leads[7][j]-.05;
   series[i][j]+=noise[m.slots[site]]-drift+(weak[i]?E.disturbance(t,m.slots[i]-2):0);
  });
 }
 m.slots.forEach((slot,i)=>rec.leads[slot]=series[i]);
 // Non riutilizzare i giudizi sui contatti anteriori sostituiti.
 const retained=rec.issue.filter(str=>!m.slots.some(k=>str.startsWith(E.names[k]+' ')));
 const repeat=!!retained.length||reasons.some(Boolean)||Object.values(art).some(Boolean);
 return {...trial,labels,leads:rec.leads,fields,reasons,repeat,who:'Studente · '+m.names.join(' '),
  unavailable:labels.filter((_,k)=>!rec.leads[k]),projection:angular?'dipolo':'variante alta'};
}
const api={begin,acquire,modes};
if(typeof module!=='undefined')module.exports=api;else root.VisitaExtensions=api;
})(globalThis);
