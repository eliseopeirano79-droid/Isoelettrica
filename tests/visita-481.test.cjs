const {test}=require('node:test'),assert=require('node:assert/strict');
const {app}=require('./harness.cjs'),{catalog}=require('../tools/valida-visite.cjs');
const R=require('../visita/estensioni.js'),E=require('../visita/segnale.js'),engine=require('../engine.js');
const list=catalog();
test('Proiezioni · dal dipolo in 5000 istanti, derivate simultanee, sedi specchiate e perdita del riferimento',t=>{
 const h=app();t.after(h.close);
 for(const id of ['inversione-elettrodi','stemi-posteriore','stemi-inferiore-vd']){
  const s=E.source(h.w.ISO_APP,list.find(v=>v.id===id).initial.ecg,481);
  const seg=E.freeze(s,3000);
  for(const kind of ['posteriori','destre','alte']){
   const m=R.modes[kind],a={...R.begin(kind),mount:E.clean(),pads:m.centres.map(([x,y])=>({x,y})),art:{}};
   const get=()=>R.acquire(s,3000,a,engine);
   const v=get();assert.equal(v.repeat,false);assert.equal(v.labels.length,12);
   for(let j=0;j<5000;j++){
    const xyz=[];s.vec(3000+2*j,xyz);
    for(const [i,k] of m.slots.entries()){
     const angle=m.angles?.[i]*Math.PI/180;
     const sample=kind==='alte'?seg.leads[k][j]*(i?.60:.55)-(i?.05:.06):
      (xyz[0]*Math.cos(angle)+xyz[2]*Math.sin(angle))*m.gain[i]*s.amp;
     assert.ok(Math.abs(sample-v.leads[k][j])<1e-12);
    }
    for(let i=0;i<12;i++)if(!m.slots.includes(i))assert.ok(Math.abs(v.leads[i][j]-seg.leads[i][j])<1e-12);
   }
   if(kind==='posteriori'&&id==='stemi-posteriore'){
    const e=s.ev.find(e=>e.kind==='V'&&e.t>3400),j=Math.round((e.t-3000+130)/2);
    assert.ok(v.leads[7][j]<0&&v.leads.slice(9).every(x=>x[j]>0));
   }
   a.pads.reverse();const wrong=get();
   assert.equal(wrong.repeat,true);assert.deepEqual(wrong.leads[m.slots[0]],v.leads[m.slots.at(-1)]);
   a.pads[0].y=30;assert.equal(get().leads[m.slots[0]],null);
   a.mount[2].contact='off';assert.ok(get().leads.every(x=>x===null));
  }
 }
});

const {motion,budget}=require('../visita/persona.js');
test('Paziente · sforzo respiratorio, incoscienza e movimento ridotto',()=>{
 const s={seed:7,ms:200,parlaFino:1200};
 const patient=(cosc,fr,still=false)=>motion({cosc,fr},s,1,Math.PI,still);
 const a=patient('vigile',14),b=patient('sofferente',28),c=patient('incosciente',0);
 assert.ok(a.speaking&&!b.speaking&&!c.speaking);
 assert.ok(b.shrug>a.shrug&&b.effort>a.effort);
 assert.equal(c.blink,1);assert.equal(c.gaze,0);assert.equal(c.breath,0);
 const d=patient('vigile',14,true);
 assert.equal(d.gaze+d.jaw+d.shrug+d.breath,0);
});
test('Rendering adattivo · isteresi, limiti e intervalli a scheda sospesa',()=>{
 for(const lite of [true,false]){
  const b=budget(lite,2),start=b.ratio;
  for(let i=0;i<60;i++)b.sample(10000);
  assert.equal(b.ratio,start);
  for(let i=0;i<120;i++)b.sample(70);
  assert.equal(b.ratio,.64);
  for(let i=0;i<120;i++)b.sample(16);
  assert.equal(b.ratio,lite?.86:1.35);
 }
});

const phone=require('../ecocardio/sonda-remota.js'),acq=require('../ecocardio/pratica.js');
test('Sonda · matrice relativa, discontinuità 359°/0°, perdita del sensore e dati estranei',()=>{
 const m=(alpha,beta=0,gamma=0)=>phone.matrix({alpha,beta,gamma});
 const degrees=(a,b)=>phone.angles(a,b).map(n=>Math.round(n*1e4)/1e4+0);
 assert.deepEqual(degrees(m(359),m(4)),[5,0,0]);
 assert.deepEqual(degrees(m(55,40,60),m(55,40,60)),[0,0,0]);
 assert.deepEqual(degrees(m(0),m(3,10,-8)),[3,10,-8]);
 assert.equal(m(null),null);
 assert.equal(phone.angles(m(0),m(0,90)),null);
 for(const raw of ['[]','bad','[2,0,0,0]','[4,-200,0,0]','[3,null,1,1]','[4,0,0,0,0]'])
  assert.equal(phone.sample(raw,2),null);
 assert.deepEqual(phone.sample('[4,-1,2.1,3]',2),[4,-1,2.1,3]);
 assert.throws(()=>phone.code(btoa('v=0\nm=application 9\nm=audio 9'),'answer'));
});
test('Eco · accoppiamento, interposizione costale e indicazioni orientate',()=>{
 const v={labels:['VS','VD','AS','AD'],id:'a4c',apex:true,annulus:true,signal:true};
 assert.ok(acq.quality(v).ok);
 assert.match(acq.quality({...v,contact:0,obstruction:.9}).msg,/Contatto/);
 assert.match(acq.quality({...v,obstruction:.72}).msg,/costale/);
 for(const [a,b] of [[-16,'+'],[18,'−']]){
  const q=acq.quality({...v,fan:a,angle:Math.abs(a)});
  assert.equal(q.ok,false);assert.ok(q.hint.includes(b));
 }
});

const P=require('../visita/percorsi.js'),H=require('../visita/storie.js'),Rit=require('../visita/ritmo.js');
test('Tutti gli scenari · le biforcazioni sono reali e la risposta non recita il referto futuro',()=>{
 let n=0;
 for(const c of list){
  assert.ok(P.specs[c.id]?.focus,c.id);
  for(const a of Object.keys(P.choices)){
   const key=P.next(c,{phase:0},a);
   if(!key)continue;
   n++;
   const s={state:c.states[key],stage:key,phase:1};
   assert.notEqual(H.after(c,s),s.state.txt);
   assert.notEqual(H.answer(c,s,'Come si sente adesso?')[1],s.state.txt);
   assert.doesNotMatch(H.after(c,s),/QRS|ritmo sinusale|blocco|cardioversione|elettrocardio/i);
  }
 }
 assert.equal(n,27);
});
test('Colloquio · circostanze, aderenza, allergie e testimone sono indipendenti',()=>{
 for(const c of list.slice(0,8)){
  const s={state:c.initial};
  assert.equal(H.answer(c,s,'Non è allergico a farmaci?')[2],'allergy');
  assert.equal(H.answer(c,s,'Non ha dimenticato i farmaci?')[2],'adherence');
  const reply=H.answer(c,s,'E quando sale le scale?');
  assert.equal(reply[2],'trigger');s.lastReply={phase:s.phase,reply};
  assert.deepEqual(H.answer(c,s,'Può ripetere?'),reply);
 }
 const c=list[4],s={state:c.initial};
 assert.equal(H.answer(c,s,'Cosa ha visto sua figlia prima?')[1],c.witness);
});
test('Rivalutazione e affidabilità richiedono evidenza distinta dopo una scelta',()=>{
 const s={known:{},notes:{compare:'spiegazione del tracciato'},records:[{who:'Studente',repeat:false}],clips:[],phase:1,
  log:[{type:'controllo',phase:1},{type:'ipotesi',phase:1},{type:'controllo',phase:1,reliable:false}]};
 const result=()=>P.evaluate(s,list[0]).result.map(v=>v[1]);
 assert.equal(result()[5],false);assert.equal(result()[2],false);
 s.log.at(-1).reliable=true;s.records.push({who:'Studente',repeat:false});
 assert.ok(result()[5]);assert.ok(result()[2]);
});
test('Battito · distinguere tempi condivisi, confronti per fase circolare e stati diversi',()=>{
 const r={phase:1,at:4000};
 const prior={phase:0,frames:[{at:5000,phase:.01,live:true}]};
 const a={phase:1,frames:[{at:5100,phase:.01,live:false},{at:5000,phase:.99,live:true}]};
 const b={phase:1,frames:[{at:16000,phase:.94},{at:17000,phase:.86},{at:17100,phase:.5}]};
 assert.equal(Rit.closest([prior,b,a],r),a);
 assert.equal(Rit.sync(a,r,1008,.02).delta,-8);
 assert.equal(Rit.sync(a,r,1100,.02).delta,null);
 assert.equal(Rit.sync(b,r,9000,.01).frame.phase,.94);
 assert.equal(Rit.sync(b,r,121,null),null);
});
test('Fonendoscopio · inviluppi deterministici, campana e variabilità fra battiti',()=>{
 const pos={x:610,y:390},beat={pump:true,s1:45,s2:335,qrs:1200};
 const audio=(qrs,bell=false)=>Rit.sound('im',{...beat,qrs},Rit.weights('im',pos,'laterale','espira',bell));
 const a=audio(1200);
 assert.deepEqual(a,audio(1200));assert.notDeepEqual(a,audio(1700));assert.notDeepEqual(a,audio(1200,true));
 assert.ok(a.slice(0,360).every(t=>t===0));assert.ok(a.every(t=>Number.isFinite(t)&&Math.abs(t)<1));
});

test('Rumore sulle posteriori · riferimento di Wilson, contatto, arti invertiti e sorgente intatta',t=>{
 const h=app();t.after(h.close);
 const s=E.source(h.w.ISO_APP,list[2].initial.ecg,482),m=R.modes.posteriori;
 const a={...R.begin('posteriori'),mount:E.clean(),pads:m.centres.map(([x,y])=>({x,y})),art:{}};
 const read=()=>R.acquire(s,3000,a,engine);
 const base=read();Object.assign(a.art,{rete:true,deriva:true,tremore:true,movimento:true});
 a.mount[7].contact='debole'; E.connect(a.mount,0,1);
 const r=read(),clean=E.freeze(s,3000),std=E.acquire(clean,a.mount,a.art,engine);
 assert.ok(r.repeat);assert.equal(r.unavailable.length,0);
 for(let i=9;i<12;i++){
  for(let j=0;j<5000;j++)assert.ok(Math.abs((r.leads[i][j]-base.leads[i][j])-(std.leads[i][j]-clean.leads[i][j]))<1e-10);
 }
 for(let i=0;i<9;i++)assert.deepEqual(r.leads[i],std.leads[i]);
 a.art={};a.mount=E.clean();assert.deepEqual(read().leads,base.leads);
});
test('Prelievo, unità e opzione avversa con rivalutazione',()=>{
 const c=list[13],s={phase:0},inf=list[1];
 assert.equal(P.potassium(c,s),7.4);s.phase++;assert.equal(P.potassium(c,s),7.4);
 s.phase++;assert.equal(P.potassium(c,s),5.9);
 for(const [x,u,ok] of [['7,4','mmol/L',true],[' 7.4 ','mmol/L',true],['7.4','mg/dL',false],['74','mmol/L',false],['7,4','mmHg',false]])
  assert.equal(P.confirmLab('7,4 mmol/L · riferimento',x,u),ok);
 const stage=P.next(inf,{phase:0},'nitrato');
 assert.equal(stage,'crollo');assert.equal(P.next(inf,{phase:1,stage},'coronarie'),'riperfusa');
 assert.equal(P.next(inf,{phase:1,stage:'riperfusa'},'coronarie'),null);
});
test('Revisione del ciclo · ogni riferimento appartiene al segmento, senza polso implicito',()=>{
 const ev=[{kind:'A',t:64,meta:{}},...[200.3,546.2,1101,9890].map(t=>({kind:'V',t,meta:{rr:800}}))];
 const scenario=polso=>({pz:{polso},ecg:['fa']});
 const first=Rit.landmarks({ev},scenario(true),310);
 assert.equal(first.qrs,202);
 assert.equal(first.atrium,64);
 assert.equal(first.next,548);
 assert.equal(first.prev,undefined);
 assert.ok(first.qrs<first.s1&&first.s1<first.flow&&first.flow<first.s2&&first.wrist<first.s2);
 const fast=Rit.landmarks({ev},scenario(true),548);
 assert.equal(fast.prev,202);
 assert.equal(fast.wrist,undefined);
 const pea=Rit.landmarks({ev},scenario(false),1200);
 assert.equal(pea.qrs,1102);
 for(const key of ['wrist','s1','flow','s2'])assert.equal(pea[key],undefined);
 const end=Rit.landmarks({ev},scenario(true),9998);
 assert.equal(end.s2,undefined);
 assert.equal(end.next,undefined);
 assert.deepEqual(Rit.landmarks({ev:[]},scenario(true),0),{});
});
