const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../visita/segnale.js'),engine=require('../engine.js'),{app}=require('./harness.cjs');
const cases=require('../casi-dati-2.js').CASI;
const inv=cases.find(c=>c.id==='inversione-elettrodi');
for(const [id,state] of [['normale',inv.stati.corretto],['patologico',cases.find(c=>c.id==='stemi-inferiore-vd').stati.arrivo]]){
 test('Visita · 5000 campioni simultanei, '+id+' · arti, V1/V2, ritorno e Einthoven',t=>{
  const h=app();t.after(h.close);
  const a=h.w.ISO_APP,st=E.source(a,state.ecg,82);
  assert.throws(()=>E.source(a,inv.stati.arrivo.ecg,82));
  assert.equal(st.cfg.artefatti,null);
  const seg=E.freeze(st,3210),pads=E.clean(),ref=seg.leads;
  assert.equal(ref[0].length,5000);
  const check=(map)=>{
    const rec=E.acquire(seg,pads,{},engine);
    for(let i=0;i<5000;i++){
      for(let k=0;k<12;k++)assert.ok(Math.abs(rec.leads[k][i]-(map[k]===-1?-ref[0][i]:ref[map[k]??k][i]))<1e-12);
      assert.ok(Math.abs(rec.leads[0][i]+rec.leads[2][i]-rec.leads[1][i])<1e-12);
    }
    assert.equal(rec.repeat,!!map.length);
  };
  check([]);E.connect(pads,1,0);check([-1,2,1,4,3,5]);
  E.connect(pads,0,0);check([]);E.connect(pads,5,4);check([0,1,2,3,4,5,7,6]);
  E.connect(pads,4,4);check([]);
  pads[4].y-=65;pads[5].y-=65;
  const high=E.acquire(seg,pads);
  assert.ok(high.repeat);
  assert.ok(Math.abs(high.leads[6][500]-(ref[6][500]*.55-.06))<1e-12);
  E.connect(pads,0,1);pads[0].contact='debole';pads[8].contact='off';
  const mix=E.acquire(seg,pads,{rete:true,tremore:true,deriva:true,movimento:true},engine);
  assert.deepEqual(mix.unavailable,['V5']);assert.ok(mix.technical);
  for(let i=0;i<5000;i++)assert.ok(Math.abs(mix.leads[0][i]+mix.leads[2][i]-mix.leads[1][i])<1e-12);
  const open=E.clean();open[0].wire=null;
  assert.equal(E.acquire(seg,open).leads.filter(Boolean).length,1);
  assert.ok(E.acquire(seg,open).leads[2]);
  E.connect(open,1,2);assert.equal(E.acquire(seg,open).unavailable.length,12);
 });
}
test('I centri restano indipendenti e gli scambi sono biunivoci',()=>{
 const p=E.clean();p[7].y+=70;
 assert.equal(E.locate(p[7]).type,'fuori');
 for (const i of [6,8,9])assert.equal(E.locate(p[i]).i,i);
 E.connect(p,0,1);const q=E.correction(p,0);
 assert.equal(p[0].wire,1);assert.equal(q[0].wire,0);assert.equal(q[1].wire,1);
});
