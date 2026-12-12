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
 const valid=ref[2].i===2&&new Set(ref.map(p=>p.i)).size===4&&ref.every(p=>p.i>=0&&p.i<4&&!p.weak);
 const angular=m.angles?.map((ang,i)=>[Math.cos(ang*Math.PI/180)*m.gain[i],Math.sin(ang*Math.PI/180)*m.gain[i]]);
 const fields=m.centres.map(([x,y],i)=>{
  const p=pads[i],wire=m.slots[i]-2;
  labels[m.slots[i]]=m.names[i];
  const site=p?m.centres.findIndex(([u,v])=>Math.hypot(u-p.x,v-p.y)<=30):-1;
  const connected=mount.find(a=>a.wire===wire);
  if(!valid||!connected||connected.contact!=='ok'||site<0||art.movimento||art.rete||art.deriva||art.tremore){
   reasons.push(!valid?'Riferimento degli arti non modellato':!connected||connected.contact!=='ok'?'Collegamento insufficiente':site<0?'Sede fuori modello':'Artefatto non modellato per la proiezione');
   series.push(null);return -1;
  }
  reasons.push(site!==i?'Sede di '+m.names[site]:'');series.push(new Float64Array(10*E.fs));return site;
 });
 for(let j=0;j<E.fs*10;j++){
  if(angular)stream.vec(start+j*1000/E.fs,vec);
  fields.forEach((site,i)=>{
   if(site<0)return;
   if(angular){
    const [x,z]=angular[site];series[i][j]=(x*vec[0]+z*vec[2])*stream.amp;
   }else series[i][j]=site===0?.55*seg.leads[6][j]-.06:.60*seg.leads[7][j]-.05;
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
