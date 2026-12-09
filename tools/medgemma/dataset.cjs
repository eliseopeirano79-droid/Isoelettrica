/* Esempi sintetici generati dal simulatore, in formato JSONL su stdout. */
'use strict';
const {createHash}=require('node:crypto');
const {SCENARIOS}=require('../../data.js');
const {Stream}=require('../../engine.js');
const quiz=require('../../quiz.js');
const {read}=require('../../medical-ai/ecg-measures.js');
const eco=require('../../eco.js');
const amb=require('../../ambulatorio.js');
const hash=s=>createHash('sha256').update(s).digest('hex');
function write(id,family,patient,task,question,answer,source,truth){
  const row={id,family,patient,task,source,synthetic:true,review:truth?'deterministico':'da_revisionare',
    messages:[{role:'user',content:question},{role:'assistant',content:answer}],truth:truth||null};
  row.digest=hash(JSON.stringify(row));process.stdout.write(JSON.stringify(row)+'\n');
}
for(const sc of SCENARIOS){
  const family=sc.cat, q=sc.card;
  write(sc.id+'-meccanismo',family,sc.id,'fisiopatologia','Spiega dalle basi il quadro «'+sc.name+'». Collega meccanismo e reperto.',
    [q.def,q.meccanismo,q.guarda,q.soffio].filter(Boolean).join(' '),'data.js · '+sc.id);
  if(q.dd?.length)write(sc.id+'-dd',family,sc.id,'differenziale','Quali alternative vanno considerate nel caso simulato «'+sc.name+'»?',
    q.dd.join(' '),'data.js · '+sc.id);
  if(q.trappole)write(sc.id+'-errore',family,sc.id,'correzione','Sto studiando «'+sc.name+'». Quale errore interpretativo dovrei evitare?',
    q.trappole,'data.js · '+sc.id);
  if(!sc.quiz)continue;
  for(const seed of [17,47,83]){
    const sample=quiz.create(sc,seed), st=new Stream(sample.cfg,sample.seed);st.ensure(7500);
    const m=read(st,7500), id=sc.id+'-'+seed;
    if(Number.isFinite(m.hr)){
      const answer=Math.round(m.hr)+' bpm';
      write(id+'-fc',family,sc.id,'calcolo','Nel caso sintetico '+sc.name+' il monitor misura un intervallo RR di '+m.rr.toFixed(5)+' ms. Calcola la frequenza e rispondi solo in bpm interi.',answer,'ECG.Stream / IsoEcgMeasures.read',{kind:'numero',unit:'bpm',value:Math.round(m.hr),tolerance:0});
    }
    if(m.qrs!=null){
      const answer=Math.round(m.qrs)+' ms';
      write(id+'-tool',family,sc.id,'strumento','Il lettore ECG del caso '+sc.name+' restituisce '+JSON.stringify({tipo:m.beat,QRS_ms:m.qrs,RR_ms:m.rr})+'. Riporta solo la durata del QRS in millisecondi interi.',answer,'eventi ventricolari / IsoEcgMeasures.read',{kind:'numero',unit:'ms',value:Math.round(m.qrs),tolerance:0});
    }
    if(m.pr==null)write(id+'-pr',family,sc.id,'incertezza','Nel caso '+sc.name+' il lettore di intervalli restituisce PR=null e stato='+m.state+'. Quale valore di PR puoi riferire? Rispondi con una sola parola.','indisponibile',
      'IsoEcgMeasures.read / PR mancante',{kind:'parola',value:'indisponibile'});
  }
}
for(const v of eco.VISTE){
  write('eco-'+v.id,'Acquisizione ecografica','vista-'+v.id,'ecografia','Come cerco la vista '+v.nome+' e quali strutture mi aspetto nel piano ideale?',v.sonda+' '+v.vedi,'eco.js · VISTE/'+v.id);
}
for(const l of eco.VALVULOPATIE){
  for(const grade of Object.keys(l.gradi)){
    const lesion={...l,grado:grade,g:l.gradi[grade]}, dir=l.tipo==='stenosi'?1:-1;
    const m=eco.misureCW(l.valv,lesion,dir), value=Math.round(m.picco);
    write('eco-'+l.id+'-'+grade,'Valvulopatie',l.id,'gradiente','Per '+l.nome+' '+grade+' il modello CW simulato fornisce Vmax='+m.vmax.toFixed(5)+' m/s. Stima il gradiente di picco con Bernoulli semplificata, in mmHg interi. Rispondi solo con numero e unità.',value+' mmHg',
      'eco.js · misureCW',{kind:'numero',value,unit:'mmHg',tolerance:0});
  }
}
for(const [id,c] of Object.entries(amb.casi))write('amb-'+id,'Valvulopatie',id,'integrazione','Caso virtuale. '+c.storia+' È stato selezionato il quadro '+c.conclusione+'. Come si collegano auscultazione, ECG ed eco?',c.sintesi,'ambulatorio.js · '+id);

for(const entry of require('../../pathology-catalog.js').structural){
  write(entry.id+'-anatomia',entry.family,entry.id,'anatomia',
    'Quale struttura è coinvolta in «'+entry.name+'» e cosa posso concludere dalla sua rappresentazione anatomica?',
    entry.description+' Repere nel modello: '+entry.target+'. Copertura del laboratorio: '+entry.preview+'.',
    'pathology-catalog.js · '+entry.id);
}
