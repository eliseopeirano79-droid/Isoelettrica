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
function vary(H,n){
 const [skin,hair,gown,w,z]=palettes[n%8];
 const g=(v,m,r)=>Math.exp(-((v-m)**2)/(r*r));
 for(const v of Object.values(H.varianti)){
  function warp(x,y,d){
   const face=g(y,6.6,.41),nose=g(y,7.02,.16)*g(x,0,.135);
   return [x*(1+(w-1)*(g(y,4,2.1)+face*.72)),y,d*(1+(z-1)*g(y,2.4,1.95))+(d>1?nose*.06*(n%3-1):0)];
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
 let stamp='';
 function reset(){
  for(const item of objects){item.top.material.dispose();group.remove(item.obj);}
  objects.length=0;
 }
 function sync(){
  const cfg=view(),next=JSON.stringify([cfg.pads,cfg.aha,cfg.ready,cfg.tip,cfg.tools?.listen]);
  if(stamp!==next){
   stamp=next;reset();ports.forEach(pt=>pt.setScalar(50));
   const pads=cfg.ready?[...cfg.pads]:[];
   if(cfg.tip&&cfg.tools?.listen)pads.push({...cfg.tip,scope:true});
   for(const p of pads){
    const a=anchor(T,C.mesh,C.dati,C.variante,p);if(!a)continue;
    if(p.x>180&&p.x<820)ports[objects.length]?.fromArray(a.point);
    const obj=new T.Group(),disk=new T.Mesh(base,white),top=new T.Mesh(cap,new T.MeshStandardMaterial({color:p.scope?'#344c63':root.VisitaECG.colors[+!!cfg.aha][p.wire]||'#aaa'}));
    obj.add(disk,top);top.position.y=.003;if(p.scope)obj.scale.setScalar(1.6);group.add(obj);objects.push({obj,a,top,p});
   }
  }
  for(const {obj,a,p} of objects){
   const {pos,normal}=a.update(),chest=p.x>180&&p.x<820;
   obj.position.copy(pos).addScaledVector(normal,chest?.0025:.002);
   obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),normal);
  }
 }
 return {sync,release(){reset();scene.remove(group);white.dispose();base.dispose();cap.dispose();}};
}
root.VisitaCorpo={vary,anchor,attach,palettes};
})(globalThis);
