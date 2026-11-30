// node tools/verifica-eco-479.cjs [report.json]
// Campionamento deterministico della posa e del ciclo. Le variazioni topologiche
// sono indicatori da rivedere: un ostio o una tangenza possono cambiare il numero di componenti.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const E=require('../eco.js'),S=require('../ecocardio/sezioni.js'),C=require('../ecocardio/color.js');
const dot=(a,b)=>a.reduce((r,x,i)=>r+x*b[i],0);
function carica(nome){
  const bytes=fs.readFileSync(path.join(__dirname,'../prototipo-cuore',nome)),len=bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.subarray(20,20+len)),bin=bytes.subarray(28+len);
  function leggi(id){
    const a=doc.accessors[id],view=doc.bufferViews[a.bufferView];
    const T={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    return new T(bin.buffer,bin.byteOffset+(view.byteOffset||0)+(a.byteOffset||0),a.count*(a.type==='VEC3'?3:1));
  }
  return doc.nodes.filter(n=>n.mesh!==undefined).map(n=>{
    const p=doc.meshes[n.mesh].primitives[0],nome=n.extras?.sourceName||n.name.replaceAll('_',' ');
    return {...E.salda(leggi(p.attributes.POSITION),leggi(p.indices)),nome,tipo:E.tipoDi(nome),layer:n.extras?.layer,asseEtichetta:n.extras?.ecoTrunkAxis};
  });
}
const M=carica('heart-eco.glb'),G=E.reperi(M);E.correggiSetto(M,G);G.V=E.valvole(M,G);G.Tr=E.torace(G);
G.ossa=carica('torace-eco.glb').filter(m=>['osso','cartilagine'].includes(m.layer));
const tissues=M.filter(m=>/^(Left ventricle|Right ventricle|Left atrium|Right atrium|Ascending aorta|Pulmonary trunk|Aortic arch|.*papillary)/i.test(m.nome));
const phases=[0,.045,.075,.18,.31,.345,.395,.445,.51,.68,.87,.982];
const controls=[[0,0,0,0,0],[0,0,0,-2,1],[0,0,0,2,-1],[0,-12,0,0,0],[0,12,0,0,0],[0,0,20,0,0],
  [0,0,-20,0,0],[60,0,0,0,0],[-60,0,0,0,0],[87,-33,21,2,3],[-142,31,-41,-2,-3],[180,45,-45,0,0],[-180,-45,45,0,0],[30,8,-6,1,-1],[-30,-8,6,-1,1],[90,0,0,0,0]];
const scenarios=[null,...E.VALVULOPATIE.flatMap(v=>['lieve','moderata','severa'].map(grado=>({...v,grado,g:v.gradi[grado]})))];
const report={viste:15,pose:0,fotogrammi:0,tagli:0,confrontiIntegrali:0,raffinamenti:0,transizioni:[],color:{},errori:[],strutture:tissues.map(m=>m.nome)};
function examine(base,params,les,view,cam,refined=false){
  const [rot,fan,incl,dx,dy]=params,cm=G.Tr.cm;
  const contact=E.suPelle(G.Tr,[base.o[0]+dx*cm,base.o[1]+dy*cm,base.o[2]+40*cm],[0,0,-1]);
  const skin=(dx||dy)&&contact?E.scivola(G.Tr,base,contact):base;
  const plane=E.orienta3(skin,...[rot,fan,incl].map(a=>a*Math.PI/180));report.pose++;
  const memo={idVista:view,idQuadro:'normale',grado:les?.grado||'moderata',les:les?.id||'',posa:{o:skin.o,d:skin.d,u:skin.u,prof:skin.prof},
    rot,fan,incl,profUtente:0,fc:70,contr:1,coste:true,guadagno:0};
  const candidates=cam.map(i=>i.field.candidati(plane));let previous=null,change=null;
  const checks=refined?phases.filter((_,i)=>i%2===0):phases;
  for(const [fi,phase] of checks.entries()){
    report.fotogrammi++;const c=E.contrazione(phase);let components=0;
    const caseName=les?les.id+'-'+les.grado:'fisiologico';
    const totals=report.color[caseName] ||= {campioni:0,segnale:0,aliasing:0};
    const valves=G.V.map(v=>S.anelloAttuale(v,G,c,E.deforma));
    for(const jet of E.gettiValvolari(G,valves,les,phase,c)){
      if(les && (jet.valve!==les.valv || jet.reverse!==(les.tipo==='insufficienza')))continue;
      const j=C.project(jet,plane);
      for(const t of [.15,.4,.7])for(const offset of [-.24,0,.24]){
        const u=j.x+t*j.length*j.u+offset*j.r0,d=j.y+t*j.length*j.d;
        if(d<=0 || Math.abs(u)>d || Math.hypot(u,d)>plane.prof)continue;
        const velocity=C.sample(j,u,d);totals.campioni++;
        if(Math.abs(velocity)>.03)totals.segnale++;if(Math.abs(velocity)>.65)totals.aliasing++;
        if(!Number.isFinite(velocity))report.errori.push({causa:'velocità non finita',pose:{...memo,fase:phase}});
      }
    }
    for(const [i,{m,field}] of cam.entries()){
      const mesh=field.aggiorna(c),cut=E.taglia({...mesh,tri:candidates[i]},plane.o,plane.n,true);report.tagli++;
      for(const loop of cut){
        components++;for(let j=0;j<loop.p.length;j+=3){
          const r=dot([0,1,2].map(k=>loop.p[j+k]-plane.o[k]),plane.n);
          if(!Number.isFinite(r)||Math.abs(r)>2e-5){report.errori.push({causa:'punto fuori piano',mesh:m.nome,pose:{...memo,fase:phase}});break;}
        }
      }
      if(fi===(i%checks.length)){
        const all=E.taglia(mesh,plane.o,plane.n,true);report.confrontiIntegrali++;
        if(all.length!==cut.length || all.some((ch,j)=>ch.chiusa!==cut[j].chiusa || ch.p.length!==cut[j].p.length || ch.p.some((v,k)=>v!==cut[j].p[k])))
          report.errori.push({causa:'disaccordo taglio integrale',mesh:m.nome,pose:{...memo,fase:phase}});
      }
    }
    if(previous!==null && Math.abs(components-previous)>=4 && !change)change={fase:phase,delta:components-previous};
    previous=components;
  }
  if(change && !refined){
    report.transizioni.push({version:1,pose:{...memo,fase:change.fase},color:true,delta:change.delta});
    for(const sign of [-1,1]){const neighbour=[...params];neighbour[1]=Math.max(-45,Math.min(45,fan+2*sign));neighbour[2]=Math.max(-45,Math.min(45,incl+sign));
      examine(base,neighbour,les,view,cam,true);report.raffinamenti++;}
  }
}
for(const [j,les] of scenarios.entries()){
  G.q={...E.QUADRI[0].p,dil:les?.g.dil||0,ipert:les?.g.ipert||0};
  const cam=tissues.map(m=>({m,field:S.movimento(m,G,E.deforma)}));
  for(const [i,{id}] of E.VISTE.entries()){
    const base=E.piano(G,id),index=(j+i)%controls.length;
    examine(base,controls[0],les,id,cam);
    if(index!==0)examine(base,controls[index],les,id,cam);
  }
  // Un getto stretto può sfuggire al piano nominale. Raffina il ventaglio
  // attorno alla finestra pertinente se il primo campionamento non lo intercetta.
  const key=les?les.id+'-'+les.grado:'fisiologico';
  if(!report.color[key].segnale){
    const id=les?.valv==='aortica'?'a5c':'a4c',base=E.piano(G,id);
    for(const angle of [-12,-8,-4,-2,2,4,8,12]){examine(base,[0,angle,0,0,0],les,id,cam,true);report.raffinamenti++;}
    if(!report.color[key].segnale)report.errori.push({causa:'getto mai campionato',quadro:key});
  }
}
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,transizioni:report.transizioni.length,errori:report.errori.length}));
if(report.errori.length)process.exitCode=1;
