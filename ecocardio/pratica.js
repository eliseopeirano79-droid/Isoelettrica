/* Criteri geometrici per il simulatore. Le tolleranze sono didattiche,
   non soglie per interpretare un'ecografia clinica. */
(function(root){
'use strict';
const targets={
 plax:['VS AS Ao','Se manca la radice aortica, orienta il piano lungo il tratto di efflusso.'],
 'psax-ao':['Ao','Inquadra la radice, poi ruota fino a una sezione trasversa.'],
 'psax-mv':['VS','Se vedi papillari al posto dei lembi, torna verso la base.'],
 'psax-pm':['VS','Cerca entrambi i papillari evitando un taglio ellittico.'],
 'psax-ap':['VS','Se resta l’apparato sottovalvolare, inclina verso l’apice.'],
 'rv-in':['AD VD','Apri l’afflusso destro inclinando verso l’anca destra.'],
 'rv-out':['AP','Ritrova il tronco polmonare e la sua valvola.'],
 'rv-focus':['VD AD','Sposta il centro sul ventricolo destro senza escludere la base.'],
 a4c:['VS VD AS AD','Se l’apice è rotondo o escluso, fai scorrere la sonda verso l’apice reale.'],
 a5c:['VS Ao','Se manca l’efflusso, correggi il ventaglio verso la base aortica.'],
 a2c:['VS AS','Ruota sul contatto apicale e mantieni visibili apice e mitrale.'],
 a3c:['VS Ao','Ruota per allineare efflusso e asse lungo sinistro.'],
 sub:['AD VD','Se manca il cuore oltre il fegato, riduci l’angolo col piano addominale.'],
 'sub-vci':['VCI','Segui la cava fino alla giunzione con l’atrio destro.'],
 supra:['Arco','Segui la curvatura longitudinale fra aorta ascendente e discendente.']
};
// Mappa sviluppata del manichino ↔ ellisse di Z-Anatomy. I parametri
// verticali corrispondono a giugulo (70) e xifoide (425) sullo schema.
function toAtlas(t,p){
 const a=(p.x-490)*Math.PI/536;
 return [t.x0+t.a*Math.sin(a),t.giugulo-(p.y-70)*(t.giugulo-t.xifoide)/355,t.zc+t.b*Math.cos(a)];
}
function toBody(t,o){
 return {x:490+Math.atan2((o[0]-t.x0)/t.a,(o[2]-t.zc)/t.b)*536/Math.PI,y:70+355*(t.giugulo-o[1])/(t.giugulo-t.xifoide)};
}
function quality({id,labels,apex,annulus,signal,angle=0,contact=100,obstruction=0,rot=0,fan=0,incl=0}){
 const [needed,hint]=targets[id]||['','Rivedi la sezione.'];
 const missing=needed.split(' ').filter(k=>!labels.includes(k));
 const short=['a4c','a2c'].includes(id)&&(!apex||!annulus);
 const msg=!signal?'Settore senza segnale anatomico utile.':short?'Apice o piano mitralico escluso. Volumetria inaffidabile.':
 missing.length?'Reperi insufficienti · '+missing.join(', '):angle>14?'Piano obliquo rispetto alla proiezione richiesta.':'Reperi geometrici principali presenti. Verifica contorni e ombre.';
 const details={short,missing,labels,angle,obstruction,contact};
 if(contact<35)return {...details,ok:false,msg:'Contatto insufficiente. Il segnale è attenuato in tutto il settore.',hint:'Riappoggia l’impronta e ripristina il contatto.'};
 if(obstruction>.6)return {...details,ok:false,msg:'Ombra costale sul centro del settore.',hint:'Scorri verso lo spazio intercostale adiacente.'};
 let action=hint;
 const [v,control]=[[fan,'ventaglio'],[incl,'basculamento'],[rot,'rotazione']].sort((a,b)=>Math.abs(b[0])-Math.abs(a[0]))[0];
 if(angle>5&&Math.abs(v)>4)action='Riduci '+control+' verso '+(v>0?'−':'+')+' e ricontrolla i reperi.';
 return {...details,ok:!!signal&&!short&&!missing.length&&angle<=14,hint:action,msg};
}
function continuous(jets,o,d,max,step){
 // Inviluppo di ogni getto lungo il fascio. Nessuna profondità restituita.
 const out=[];
 for(const jet of jets){
  const axial=-jet.v*(jet.d[0]*d[0]+jet.d[1]*d[1]+jet.d[2]*d[2]);
  let peak=0;
  for(let t=0;t<=max;t+=step){
   const x=o[0]+d[0]*t-jet.o[0],y=o[1]+d[1]*t-jet.o[1],z=o[2]+d[2]*t-jet.o[2];
   const u=x*jet.d[0]+y*jet.d[1]+z*jet.d[2];if(u<0||u>jet.L)continue;
   const r=(jet.w0+(jet.w1-jet.w0)*u/jet.L)/2;
   const f=r>0?1-Math.max(0,x*x+y*y+z*z-u*u)/(r*r):0;
   peak=Math.max(peak,f);
  }
  if(peak>0)out.push(axial*peak);
 }
 return out;
}
function instrument(panel,api){
 const bar=panel.querySelector('.eco-strip'),history=[];
 const make=(label,id,action)=>{
  const b=document.createElement('button');b.type='button';b.textContent=label;b.id=id;b.onclick=action;bar.append(b);return b;
 };
 const previous=make('Posa precedente','ecoIndietro',()=>{if(history.length)api.resume(history.pop());previous.disabled=!history.length;});
 previous.disabled=true;
 function remember(e){
  if(e.target.closest('#ecoIndietro')||!e.target.closest('#eco3d,#ecoRot,#ecoFan,#ecoInc,#ecoVistaAttiva,#ecoZero,#ecoAllena,#ecoViste,#ecoSettore,#ecoContatto,#ecoFuoco,#ecoDb,.ecoTgc,#ecoGua'))return;
  const p=api.pose();if(!p)return;
  history.push(p);if(history.length>12)history.shift();previous.disabled=false;
 }
 panel.addEventListener('pointerdown',remember,true);
 panel.addEventListener('keydown',e=>{if(e.key.startsWith('Arrow')||['Home','End','PageUp','PageDown'].includes(e.key))remember(e);},true);
 make('−1 fotogramma','ecoFramePrev',()=>api.step(-1));
 make('+1 fotogramma','ecoFrameNext',()=>api.step(1));
 const q=make('Valuta taglio','ecoValuta',()=>{
  const v=api.frame(false)?.quality;if(!v)return;
  out.hidden=false;out.textContent=v.msg+(v.ok?'':' '+v.hint);
 });
 const out=document.createElement('output');out.hidden=true;out.id='ecoQualita';bar.after(out);
 const lesson=make('Stesso flusso','ecoFlussoFisso',()=>{
  if(!api.pose())return;
  const pair=api.pair();
  if(!pair)return;
  const dlg=document.createElement('dialog');dlg.className='eco-fixed';
  dlg.innerHTML=`<h3>Un parametro alla volta</h3><div>${pair.map(a=>`<figure><img src="${a.image}" alt="Settore Doppler"><figcaption>Scala ${a.scale} cm/s · guadagno ${a.gain}</figcaption></figure>`).join('')}</div>
  <label>Perché cambia l’aspetto del getto?<textarea rows="2"></textarea></label>
  <details><summary>Confronta il ragionamento</summary>Da sinistra a destra cambia prima la scala, poi il guadagno. Il limite di Nyquist determina quando compare l’aliasing. Il guadagno cambia la visibilità del segnale debole. Il flusso è rimasto fermo. L’area colorata da sola non classifica il rigurgito.</details><button>Chiudi</button>`;
  document.body.appendChild(dlg);dlg.querySelector('button').onclick=()=>dlg.close();dlg.onclose=()=>dlg.remove();dlg.showModal();
 });
 return {q,lesson};
}
const api={targets,quality,continuous,instrument,toAtlas,toBody};
if(typeof module!=='undefined')module.exports=api;else root.EcoPratica=api;
})(globalThis);
