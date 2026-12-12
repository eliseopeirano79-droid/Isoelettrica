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
