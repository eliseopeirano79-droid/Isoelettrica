'use strict';
const assert=require('node:assert/strict');
const H=require('../visita/storie.js'),P=require('../visita/percorsi.js');
const E=require('../visita/segnale.js'),engine=require('../engine.js');
const cases=require('../casi-dati-2.js'),amb=require('../ambulatorio.js');
const {app}=require('../tests/harness.cjs');
function catalog(){
 global.VisitaStorie=H;P.extend(H);
 const list=H.build(cases,amb);P.extraCases(list);return list;
}
function validate(list,A){
 assert.equal(new Set(list.map(c=>c.id)).size,list.length,'ID visita duplicato');
 let n=0;
 for(const c of list){
  assert.ok(c.person.eta>=18&&c.title&&c.dx&&c.why,c.id);
  const seen=new Set(),pending=[[c.initial,0]];
  while(pending.length){
   const [st,phase,stage]=pending.shift();
   if(seen.has(st))continue;seen.add(st);n++;
   assert.ok(st?.pz&&typeof st.pz.polso==='boolean',c.id);
   assert.ok(A.byId[st.ecg[0]]&&st.ecg[0]!=='inv-braccia',c.id+' · sorgente '+st.ecg[0]);
   assert.ok(/^(\d+\/(\d+|—)|non rilevabile)$/.test(st.pa),c.id+' · pressione');
   assert.ok(st.spo2==null||Number.isFinite(st.spo2)&&st.spo2>=0&&st.spo2<=100,c.id+' · %');
   assert.ok(Number.isFinite(st.fr)&&st.fr>=0,c.id+' · atti/min');
   const stream=E.source(A,st.ecg,481);stream.ensure(3800);
   const v=[],out=[];stream.vec(3024,v);stream.leads(3024,v,out);
   assert.ok(out.length>=12&&out.slice(0,12).every(Number.isFinite),c.id+' · segnale');
   for(const action of Object.keys(P.choices)){
    const dest=P.next(c,{phase,stage},action);
    if(!dest)continue;
    assert.ok(Object.hasOwn(c.states,dest),c.id+' · stato '+dest);
    pending.push([c.states[dest],phase+1,dest]);
   }
  }
  for(const [a,d] of Object.entries(P.specs[c.id]?.paths||{})){
   assert.ok(P.choices[a]&&seen.has(c.states[d]),c.id+' · transizione irraggiungibile');
  }
 }
 return n;
}
function example(def,list,A){
 assert.deepEqual(def.unita,{pressione:'mmHg',saturazione:'%',respiro:'atti/min',ecg:'mV',tempo:'ms'});
 const c=list.find(c=>c.id===def.base);assert.ok(c&&Number.isSafeInteger(def.seme));
 const stream=E.source(A,c.initial.ecg,def.seme),seg=E.freeze(stream,3000);
 const trials=new Map(def.prove.map(p=>[p.id,p]));
 assert.equal(trials.size,def.prove.length,'ID prova duplicato');
 let id=def.inizio;const result=[];
 while(id!==null){
  const step=trials.get(id);assert.ok(step,'destinazione ignota o ciclo senza esito');trials.delete(id);
  assert.deepEqual([...step.cavi].sort(),[...E.sites].sort());
  const pads=E.clean().map((p,i)=>({...p,wire:E.sites.indexOf(step.cavi[i])}));
  result.push(E.acquire(seg,pads,{},engine));id=step.dopo;
 }
 assert.equal(trials.size,0,'prove irraggiungibili');return result;
}
if(require.main===module){
 const h=app(),list=catalog();
 try{
  console.log(list.length,'visite,',validate(list,h.w.ISO_APP),'stati raggiungibili nel percorso libero.');
  const trials=example(JSON.parse(require('node:fs').readFileSync(process.argv[2]||'visita/esempio.json')),list,h.w.ISO_APP);
  console.log('Richieste di ripetizione',trials.map(r=>r.repeat));
 }finally{h.close();}
}
module.exports={catalog,validate,example};
