/* Estensione della scena MakeHuman. Nessuna modifica al binario.
   Intersezione sulla mesh vestita a riposo, poi interpolazione baricentrica
   sui tre vertici animati. Non si inseguono pixel dopo il cambio di camera. */
(function(root){
'use strict';
const palettes=[
 [0xbd7958,0x3c211c,0x3e756e, .98,1.00],[0x99583e,0x66544c,0x5c7592,1.12,1.06],
 [0x925432,0x493729,0x39716a,1.05,1.13],[0x733e29,0x716056,0x456986,1.07,1.15],
 [0xc7835e,0x9b9795,0x427970,.93,.95],[0x75422d,0x261d1e,0x546787,.95,1.08],
 [0xac694a,0x655b52,0x51677e,1.13,1.03],[0xba7651,0x573f34,0x458481,1.02,1.09]
];
function room(T,scene,kind){
 const floor=0x516268,wall=kind==='urgenza'?0x66767c:kind==='visita'?0x68908b:0x75889e;
 const box=(x,y,z,w,h,d,color)=>{
  const mat=new T.MeshStandardMaterial({color,roughness:.92});mat.color.convertSRGBToLinear();
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
  o.position.set(x,y,z);o.receiveShadow=true;scene.add(o);return o;
 };
 box(0,-.013,0,9,.022,9,floor);
 box(0,1.3,-2.36,8,2.6,.04,wall);
 box(0,.12,-2.32,8,.14,.05,0x354956);
 box(0,1.26,-2.31,3.8,.21,.08,0xb9cacc);
 box(0,1.42,-2.3,3.7,.04,.12,0xecebcf);
 for(let i=0;i<5;i++)box(-.77+i*.26,1.27,-2.25,.1,.1,.033,0x415562);
 const x=kind==='urgenza'?-1.03:1.04;
 box(x,.49,-1.34,.57,.88,.5,kind==='urgenza'?0x904637:0x627885);
 box(x,.96,-1.34,.6,.05,.54,0xc0caca);
 for(let i=0;i<4;i++)box(x,.82-i*.2,-1.077,.32,.022,.04,0xc8d3d4);
 box(x,1.05,-1.34,.25,.13,.16,0xc4e4dd);
 box(x,1.12,-1.34,.19,.04,.09,0xdbe5ec);
 if(kind==='reparto')for(let i=0;i<15;i++)box(-1.48+.034*Math.cos(i),1.3,-1.63+i*.18,.08,2.4,.19,0x667a8b);
}
function vary(H,n){
 H.visita=true;
 const [skin,hair,gown,w,z]=palettes[n%8];
 const g=(v,m,r)=>Math.exp(-((v-m)**2)/(r*r));
 for(const v of Object.values(H.varianti)){
  function warp(x,y,d){
   const face=g(y,6.6,.41),nose=g(y,7.02,.16)*g(x,0,.135);
   const jaw=g(y,6.42,.25)*(n%4-1.5)*.045,shoulder=g(y,5.17,.54)*((n+1)%3-1)*.059;
   return [x*(1+jaw+shoulder+(w-1)*(g(y,4,2.1)+face*.72)),y,d*(1+(z-1)*g(y,2.4,1.95))+(d>1?nose*.06*(n%3-1):0)];
  }
  for(const name of ['pos','giunti']){
   const p=v[name];for(let j=0;j<p.length;j+=3)p.set(warp(p[j],p[j+1],p[j+2]),j);
  }
  for(const k in v.ancore)v.ancore[k]=warp(...v.ancore[k]);
 }
 return {skin,hair,gown};
}
function anchor(T,mesh,H,k,p){
 const V=(...a)=>new T.Vector3(...a),ray=new T.Raycaster(),arm=p.x<178||p.x>822;
 const geo=mesh.geometry, model=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide}));
 if(arm){
  const l=p.x<490?'R':'L',leg=p.y>362,arr=H.varianti[k].giunti;
  const joint=name=>V().fromArray(arr,3*H.ossa.indexOf(name+'.'+l));
  const o=joint(leg?'lowerleg01':'lowerarm01').lerp(joint(leg?'foot':'wrist'),Math.min(.95,Math.max(.05,.70+(p.y-(leg?525:208))*.004)));
  const d=V((p.x-(l==='R'?94:906))*.014,leg?0:1,1).normalize();
  ray.set(o.clone().addScaledVector(d,1.1),d.negate());
 }else{
  const a=(p.x-490)*Math.PI/536;
  ray.set(V(0,3.8+(325-p.y)*.007,0),V(Math.sin(a),0,Math.cos(a)));
 }
 const hit=ray.intersectObject(model,false).find(q=>q.face.materialIndex<2);
 model.material.dispose();if(!hit)return null;
 const ids=['a','b','c'].map(k=>hit.face[k]),rest=ids.map(i=>V().fromBufferAttribute(geo.attributes.position,i));
 const bary=T.Triangle.getBarycoord(hit.point,...rest,V()),tri=ids.map(()=>V()),pos=V(),normal=V();
 return {ids,bary:bary.toArray(),point:hit.point.toArray(),update(){
  ids.forEach((j,i)=>mesh.boneTransform(j,tri[i]).applyMatrix4(mesh.matrixWorld));
  T.Triangle.getNormal(...tri,normal);pos.setScalar(0);
  tri.forEach((v,i)=>pos.addScaledVector(v,bary.getComponent(i)));
  return {pos,normal};
 }};
}
// Inversione della mappa toracica. L'intersezione avviene sulla mesh
// deformata corrente. Ritroviamo il punto di riposo con le stesse coordinate
// baricentriche, per mantenere la valutazione indipendente dalla telecamera.
function local(x,y,z){return {x:Math.round(490+536*Math.atan2(x,z)/Math.PI),y:Math.round(325+(3.8-y)/.007)};}
function pick(T,C,cam,canvas,e){
 const coord=canvas.getBoundingClientRect(),ray=new T.Raycaster();
 ray.setFromCamera(new T.Vector2((e.clientX-coord.left)/coord.width*2-1,1-(e.clientY-coord.top)/coord.height*2),cam);
 const geo=C.mesh.geometry,src=geo.attributes.position;
 const deformed=new T.BufferGeometry(),pts=new T.BufferAttribute(new Float32Array(src.count*3),3),v=new T.Vector3();
 for(let j=0;j<src.count;j++)C.mesh.boneTransform(j,v).applyMatrix4(C.mesh.matrixWorld).toArray(pts.array,3*j);
 deformed.setAttribute('position',pts);deformed.setIndex(geo.index);
 const surface=new T.Mesh(deformed,new T.MeshBasicMaterial({side:T.DoubleSide}));
 const hit=ray.intersectObject(surface,false)[0];surface.material.dispose();deformed.dispose();
 if(!hit)return;
 const ids=['a','b','c'].map(k=>hit.face[k]);
 const tri=ids.map(j=>new T.Vector3().fromBufferAttribute(pts,j));
 const b=T.Triangle.getBarycoord(hit.point,...tri,new T.Vector3());
 const point=new T.Vector3();
 ids.forEach((j,i)=>point.addScaledVector(v.fromBufferAttribute(src,j),b.getComponent(i)));
 const p=local(...point.toArray());
 if(p.x<193||p.x>791||p.y<65||p.y>458||Math.abs(point.x)>1.95)return;
 return {...p,pen:e.pointerType==='pen'};
}
function attach(T,C,scene,view){
 const group=new T.Group();scene.add(group);
 const white=new T.MeshStandardMaterial({color:0xf8f8ed});
 const base=new T.CylinderGeometry(.015,.015,.003,24),cap=new T.CylinderGeometry(.008,.008,.006,20);
 const objects=[];
 // Piccole aperture solo intorno ai contatti, nel riferimento pre-skinning.
 const ports=Array.from({length:11},()=>new T.Vector3(50,50,50));
 C.camice.material.onBeforeCompile=shader=>{
  shader.uniforms.aperture={value:ports};
  shader.vertexShader='varying vec3 puntoCute;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n puntoCute=position;');
  shader.fragmentShader='varying vec3 puntoCute; uniform vec3 aperture[11];\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n for(int i=0;i<11;i++){if(distance(puntoCute,aperture[i])<0.24) discard;}');
 };
 C.camice.material.needsUpdate=true;
 // Punti solidali al triangolo anche quando la camera si sposta.
 const wireGeo=new T.BufferGeometry(),path=new T.BufferAttribute(new Float32Array(26*3),3);
 wireGeo.setAttribute('position',path);
 const wire=new T.Line(wireGeo,new T.LineBasicMaterial({color:0xcedadb}));
 wire.frustumCulled=false;wire.visible=false;group.add(wire);
 const end=new T.Vector3(),guide=new T.Vector3(),start=new T.Vector3(),tmp=new T.Vector3();
 const axisY=new T.Vector3(0,1,0),axisX=new T.Vector3(),axisZ=new T.Vector3(),basis=new T.Matrix4(),rotation=new T.Quaternion();
 let stamp='';
 function reset(){
  for(const item of objects){item.top.material.dispose();item.obj.children[2]?.material.dispose();group.remove(item.obj);}
  objects.length=0;
 }
 function sync(){
  const cfg=view(),next=JSON.stringify([cfg.pads,cfg.aha,cfg.ready,cfg.tip,cfg.tools?.listen,cfg.probe]);
  if(stamp!==next){
   stamp=next;reset();ports.forEach(pt=>pt.setScalar(50));
   const pads=cfg.ready?cfg.pads.filter(p=>p.contact!=='off'):[];
   if(cfg.ready&&cfg.probe&&cfg.probe.y<510&&cfg.tools.last!=='listen')pads.push({...cfg.probe,probe:true});
   else if(cfg.ready&&cfg.tip&&cfg.tools?.listen)pads.push({...cfg.tip,scope:true});
   for(const p of pads){
    const a=anchor(T,C.mesh,C.dati,C.variante,p);if(!a)continue;
    if(p.x>180&&p.x<820)ports[objects.length]?.fromArray(a.point);
    const obj=new T.Group(),disk=new T.Mesh(base,white),top=new T.Mesh(cap,new T.MeshStandardMaterial({color:p.scope?'#344c63':root.VisitaECG.colors[+!!cfg.aha][p.wire]||'#aaa'}));
    obj.add(disk,top);top.position.y=.003;
    if(p.probe){
     disk.scale.set(.84,25,.75);disk.position.y=.04;
     top.scale.set(1.5,1.3,1.3);top.position.y=.004;top.material.color.setHex(0x1d3c4e);
     const mark=new T.Mesh(cap,new T.MeshBasicMaterial({color:0x00b8dc}));
     mark.scale.set(.44,1,.5);mark.position.set(.012,.017,0);obj.add(mark);
    }if(p.scope){obj.scale.setScalar(1.6);top.scale.y=1.6;}group.add(obj);objects.push({obj,a,top,p});
   }
  }
  wire.visible=false;
  for(const {obj,a,p,top} of objects){
   const {pos,normal}=a.update(),chest=p.x>180&&p.x<820;
   obj.position.copy(pos).addScaledVector(normal,chest?.0025:.002);
   obj.quaternion.setFromUnitVectors(axisY,normal);
   if(p.probe&&cfg.pose?.plane){
    // L'atlante ha x a sinistra, y craniale, z anteriore. Trasporto
    // degli assi del fascio sulla colonna animata del manichino.
    C.ossa.spine02.getWorldQuaternion(rotation);
    const grip=tmp.fromArray(cfg.pose.plane.d).negate().applyQuaternion(rotation);
    axisX.fromArray(cfg.pose.plane.u).applyQuaternion(rotation);
    if(grip.dot(normal)<.22)grip.addScaledVector(normal,.22-grip.dot(normal)).normalize();
    axisZ.crossVectors(axisX,grip).normalize();axisX.crossVectors(grip,axisZ).normalize();
    obj.quaternion.setFromRotationMatrix(basis.makeBasis(axisX,grip,axisZ));
   }
   if((p.wire!=null&&p.wire===(cfg.wire??cfg.pads[cfg.sel]?.wire))||p.scope||p.probe){
    wire.visible=true;wire.material.color.copy(top.material.color);
    start.copy(obj.position).addScaledVector(tmp.copy(axisY).applyQuaternion(obj.quaternion),p.probe?.085:.012);
    const sign=start.x<0?-1:1;
    end.set(.52*sign,.68,.28);guide.set(.42*sign,Math.max(start.y+.12,1),start.z+.20);
    for(let i=0;i<26;i++){
     const u=i/25;tmp.copy(start).multiplyScalar((1-u)**2).addScaledVector(guide,2*u*(1-u)).addScaledVector(end,u*u);
     path.setXYZ(i,tmp.x,tmp.y,tmp.z);
    }
    path.needsUpdate=true;
   }
  }
 }
 return {sync,pick:(cam,cv,e)=>pick(T,C,cam,cv,e),release(){reset();scene.remove(group);white.dispose();base.dispose();cap.dispose();wireGeo.dispose();wire.material.dispose();}};
}
const api={room,vary,anchor,attach,palettes,local};
if(typeof module!=='undefined')module.exports=api;else root.VisitaCorpo=api;
})(globalThis);
