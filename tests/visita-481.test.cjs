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
