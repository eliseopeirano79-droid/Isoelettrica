/* Animazione locale. I tempi delle microespressioni sono scelte grafiche.
   Nessun intervallo del cuore, segno vitale o giudizio deriva dal renderer. */
(function(root){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
function motion(st,state,seconds,phase,still=false){
 const unconscious=st.cosc==='incosciente',stress=st.cosc==='sofferente';
 const t=still?0:seconds,seed=(state.seed%11)*.19;
 const work=unconscious?0:clamp((st.fr-18)/10,0,1);
 const cycle=(t+seed)%(3.8+seed),blink=unconscious?1:still?0:clamp(1-Math.abs(cycle-.21)/.14,0,1);
 const breath=still||!st.fr?0:Math.pow(.5-.5*Math.cos(phase+.12*Math.sin(t*.65)),1.28);
 const effort=work*breath;
 const rest=still||unconscious?0:Math.sin(.73*t+seed);
 const speaking=!still&&!unconscious&&state.ms<state.parlaFino&&(!work||breath<.8);
 const syllable=speaking?Math.max(0,Math.sin(t*21)+.36*Math.sin(13*t))*.079:0;
 return {breath,effort,blink,rest,work,speaking,
  jaw:unconscious?.115:syllable+.055*work+.095*effort,
  brow:unconscious?0:(stress?.024:0)+.03*effort,
  shrug:.08*effort+.005*rest,
  neck:unconscious?.09:.015*rest-.075*effort,
  gaze:unconscious||still?0:.006*Math.sin(2.2*t+seed)+.009*Math.tanh(6*Math.sin(t*.62))};
}
// Tachimetro di rendering separato dal tempo clinico. I passaggi di
// qualità avvengono a blocchi per evitare continui ridimensionamenti.
function budget(light,dpr){
 const max=Math.min(light?.86:1.35,dpr),min=Math.min(max,.64);
 let ratio=max,frames=0,ms=0;
 return {get ratio(){return ratio;},sample(dt){
  if(!(dt>0&&dt<600))return;
  frames++;ms+=dt;
  if(frames<12)return;
  const avg=ms/frames;frames=ms=0;
  const next=clamp(avg>45?ratio-.18:avg<23?ratio+.08:ratio,min,max);
  if(Math.abs(next-ratio)>.01){ratio=next;return ratio;}
 }};
}
function skin(H,k,geo,n){
 const {position:p,color:color,normal}=geo.attributes,gr=H.gr.find(g=>g.m===0);
 const gauss=(x,w)=>Math.exp(-x*x/(w*w));
 const age=k.length>1,man=k[0]==='M';
 const tips=[8787,8595,8982,9171,9348].map(i=>[Math.abs(p.getX(i)),p.getY(i),p.getZ(i)]);
 for(const i of new Set(H.idx.slice(gr.start,gr.start+gr.count))){
  const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i);
  if(x>3.5&&y<3.2&&z>1.8){
   // La mesh ha la stessa topologia nelle quattro versioni.
   const nail=tips.some(([a,b,c])=>Math.hypot(x-a,y-b,z-c)<.131&&normal.getX(i)*Math.sign(p.getX(i))>.14);
   if(nail)color.setXYZ(i,1.42,1.07,1.09);
  }
  if(y<6.2)continue;
  const eye=gauss(y-7.29,.138)*gauss(x-.31,.23);
  const nose=gauss(y-6.89,.039)*gauss(x-.087,.05);
  const mouth=gauss(y-6.58,.036)*gauss(x,.255),flank=gauss(x-.72,.13)*gauss(y-7,.28);
  const beard=man&&n%3!==1?.24*gauss(y-6.36,.38)*gauss(x,.68):0;
  const crease=age?.098*(gauss(y-7.68,.026)+gauss(y-7.78,.023)+gauss(y-7.13,.027)*gauss(x-.38,.28)):0;
  const ao=(z>.91?(.28*eye+.36*nose+.44*mouth+beard+crease):0);
  color.setXYZ(i,color.getX(i)*(1-ao),color.getY(i)*(1-ao-.10*flank),color.getZ(i)*(1-ao-.08*flank));
 }
 color.needsUpdate=true;
}
// Piccole superfici curve che si chiudono sulla sfera oculare. Gli
// ancoraggi sono ricavati dalle orbite della variante corrente.
function eyelids(T,H,k,group,materials){
 const v=H.varianti[k],meshes=[];
 const mat=new T.MeshStandardMaterial({roughness:.88,side:T.DoubleSide});
 mat.userData.volto=true;
 for(const side of ['L','R']){
  const i=H.ossa.indexOf('orbicularis03.'+side)*3;
  const x=v.giunti[i],y=v.giunti[i+1];
  for(const upper of [true,false]){
   const g=new T.PlaneGeometry(1,1,16,5),o=new T.Mesh(g,mat);
   o.frustumCulled=false;group.add(o);meshes.push({g,x,y,upper});
  }
 }
 let last=-1;
 group.userData.blink=(v,stress)=>{
  mat.color.copy(materials.pelle.color).multiplyScalar(.89);
  const b=clamp(v+.09*stress,0,1);
  if(Math.abs(last-b)<.016)return;
  last=b;
  for(const {g,x,y,upper} of meshes){
   const p=g.attributes.position;
   for(let j=0;j<=5;j++)for(let i=0;i<=16;i++){
    const u=i/8-1,t=j/5,arch=Math.sqrt(1-u*u),h=upper?.057:-.046;
    const dy=(h*(1-b)-.010*b)*arch*(1-t)+(upper?.105:-.096)*arch*t;
    const dx=u*.142;
    const z=1.255+Math.sqrt(Math.max(.001,.153**2-dx**2-dy**2))+.012*(1-t);
    p.setXYZ(i+17*j,x+dx,y+dy,z);
   }
   p.needsUpdate=true;g.computeVertexNormals();
  }
 };
}
const api={motion,budget,skin,eyelids};
if(typeof module!=='undefined')module.exports=api;else root.VisitaPersona=api;
})(globalThis);
