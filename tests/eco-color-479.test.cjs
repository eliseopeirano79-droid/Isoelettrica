const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../ecocardio/color.js'),S=require('../ecocardio/sezioni.js'),E=require('../eco.js');
const P={o:[0,0,0],u:[1,0,0],d:[0,1,0],n:[0,0,1],prof:20};
test('Color: segno assiale locale, fuori piano, bordo parabolico e incidenza ortogonale',()=>{
  const jet={o:[0,5,0],d:[0,1,0],L:4,w0:2,w1:2,v:1};
  assert.equal(C.sample(C.project(jet,P),0,6),-1);
  assert.equal(C.sample(C.project({...jet,o:[0,9,0],d:[0,-1,0]},P),0,6),1);
  assert.equal(C.sample(C.project({...jet,o:[0,5,2]},P),0,6),0);
  assert.equal(C.sample(C.project({...jet,o:[-1,6,0],d:[1,0,0]},P),0,6),0);
  const border=C.sample(C.project(jet,P),.7,6);assert.ok(border<0 && Math.abs(border)<.55);
});
test('Color: scala e baseline spostano i limiti e preservano il periodo; inversione della palette',()=>{
  const s={...C.defaults,scale:50,baseline:50},b=C.bounds(s);
  assert.deepEqual(b,{low:-.25,high:.75});assert.equal(C.wrap(1,b.low,b.high),0);
  assert.equal(C.wrap(.5,b.low,b.high),.5);assert.equal(C.wrap(-.5,b.low,b.high),.5);
  assert.deepEqual(C.rgb(.5,true),C.rgb(-.5,false));assert.deepEqual(C.rgb(-.5,true),C.rgb(.5,false));
  assert.deepEqual(C.box({...s,x:100,y:0,width:50,height:20}),{x:.5,y:0,w:.5,h:.2});
});
test('Le quattro valvole non producono flusso anterogrado a chiusura completa',()=>{
  for(const l of [null,...E.VALVULOPATIE.flatMap(v=>Object.keys(v.gradi).map(grado=>({...v,grado,g:v.gradi[grado]})))])
    for(const name of ['aortica','polmonare','mitrale','tricuspide'])for(let i=0;i<1000;i++){
      const f=i/1000,open=E.apertura(['aortica','polmonare'].includes(name)?'sl':'av',f);
      const flow=E.velocita(name,l,f);if(open===0)assert.ok(flow.every(j=>j.dir<0),name+' '+f);
    }
});
test('Un raccordo a tre vie mantiene tutti i rami distinti anche dopo la saldatura finale',()=>{
  const chains=[[0,1],[1,0],[-1,0]].map(([x,y])=>({chiusa:false,p:Float32Array.from([0,0,0,x,y,0])}));
  assert.equal(E.unisci(chains).length,3);
});
test('Parete concava: il primo vertice interno non autorizza a riempire contorni incrociati',()=>{
  const ring=v=>({chiusa:true,p:Float32Array.from(v.flatMap(([x,y])=>[x,y,0]))});
  const outer=ring([[0,0],[10,0],[10,10],[6,10],[6,3],[4,3],[4,10],[0,10]]);
  const cross=ring([[1,5],[9,5],[8,7],[2,7]]);
  assert.deepEqual(S.paretiAnnidate([outer,cross],P),[]);
});
test('La normale dell’anello rimane ortogonale al piano dopo una deformazione di taglio',()=>{
  const v={c:[0,0,0],r:1,n:[0,0,1]};const a=S.anelloAttuale(v,{},1,(_,p)=>[p[0],p[1],p[2]+.5*p[0]]);
  assert.ok(Math.abs(a.n[0]+.5*a.n[2])<1e-10);
});

test('Color: il segnale non riappare oltre una parete della fetta e la convergenza punta all’orifizio',()=>{
  const jet={o:[2,2,0],d:[0,1,0],L:6,w0:2,w1:2,v:1,pisa:1.5},j=C.project(jet,P);
  const wall=new Uint8Array(100),same=x=>x;
  assert.equal(C.blocked(j,2,7,2.5,7.5,wall,10,10,same,same),false);
  wall[4*10+2]=1;assert.equal(C.blocked(j,2,7,2.5,7.5,wall,10,10,same,same),true);
  assert.ok(C.sample(j,2,1.2)<0);assert.equal(C.sample(j,2,.1),0);
});

test('Diagnostica dei contorni: un incrocio proprio viene distinto da una giunzione comune',()=>{
  assert.deepEqual(S.incrociPropri([[[0,0],[8,8]],[[0,8],[8,0]],[[8,0],[9,2]]],2),[[4,4]]);
});

test('Due pareti ai lati di un ostio aperto conservano il lume e non creano un tappo',()=>{
  const scan=S.scansioni(16,16),mask=new Uint8Array(256).fill(1);
  for(const [x,sign] of [[2,-1],[4,1],[10,-1],[13,1]])
    scan.aggiungi(x,sign>0?2:13,x,sign>0?13:2,1);
  scan.applica(mask);
  assert.deepEqual([...mask.slice(8*16+2,8*16+13)],[1,1,0,0,0,0,0,0,1,1,1]);
  assert.equal(mask[1],1);
});
test('La trama dei diffusori è ripetibile e continua attraversando un voxel',()=>{
  const f=require('../eco-bmode-core.js').tramaCoerente();
  const a=f(-.00001,2.4,3.8);assert.ok(Math.abs(a-f(.00001,2.4,3.8))<.01);
  const v=f(1.81,7.5,-2.6);f(8,9,10);assert.equal(f(1.81,7.5,-2.6),v);
});

test('Un vaso descritto dalla sola superficie esterna conserva un lume aperto',()=>{
  const scan=S.scansioni(24,24,2),mask=new Uint8Array(576);
  for(const [a,b,c,d] of [[4,17,4,4],[4,4,17,4],[17,4,17,17],[17,17,4,17]])scan.aggiungi(a,b,c,d,-1);
  assert.equal(scan.applica(mask)[10*24+10],2);
  assert.equal(mask[10*24+10],0);
});

test('Penombra costale: tessuto anteriore visibile, nucleo attenuato, bordo progressivo',()=>{
  const B=require('../eco-bmode-core.js'),ombre=[99,99,99,4,4,4,4,4,99,99,99];
  const t=B.trasmissioneOssea(ombre,12,.25,12),row=(z,i)=>t[z*ombre.length+i];
  assert.equal(row(2,5),255);assert.ok(row(8,5)<30);assert.equal(row(8,0),255);
  assert.ok(row(8,1)>row(8,2) && row(8,2)>row(8,3) && row(8,3)>row(8,4));
});
