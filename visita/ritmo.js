/* I ritardi sono convenzioni della simulazione, non misure di pressione o
   di tempo di transito del singolo paziente. Tutti i tempi sono in ms. */
(function(root){
'use strict';
const clock=root.CardiacClock||(typeof require==='function'&&require('../cardiac-clock.js'));
function read(stream,t,state){
 const k=clock.read(stream,t),rr=k.RR||k.events.V?.meta.rr,elapsed=k.sinceQRS;
 const period=k.nextQRS&&k.events.V?k.nextQRS.t-k.onsetQRS:rr;
 const pump=k.organized&&state.pz.polso!==false;
 const pulse=pump&&!(state.ecg[0]==='fa'&&rr<360);
 const s1=45,s2=Math.min(355,.50*(period||800)+25),delay=175;
 return {qrs:k.onsetQRS,elapsed,rr,s1,s2,delay,pulse,pump,phase:period>0&&elapsed!=null?Math.min(.999,elapsed/period):null,
  atrial:k.sinceP,eject:pump&&elapsed>s1+35&&elapsed<s2};
}
function windowStats(stream,t,state,span=10000){
 // Il primo meta.rr può includere l'avvio del generatore. Si misurano
 // solo intervalli fra eventi effettivamente presenti nella finestra.
 const start=t-span,vs=[],radial=[],tones=[];
 for(const e of stream.ev){
  if(e.kind!=='V'||e.t<start-200||e.t>=t)continue;
  const b=read(stream,e.t,state);
  if(e.t>=start)vs.push(e.t);
  if(b.pulse&&e.t+b.delay>=start&&e.t+b.delay<t)radial.push(e.t+b.delay);
  if(b.pump&&e.t+b.s1>=start&&e.t+b.s1<t)tones.push(e.t+b.s1);
 }
 const intervals=times=>times.slice(1).map((u,i)=>u-times[i]);
 const rr=intervals(vs),pr=intervals(radial);
 return {count:vs.length,pulse:radial.length,rr,vs,radial,tones,irregular:pr.length>1&&Math.max(...pr)-Math.min(...pr)>100,
  rate:rr.length?Math.round(60000*rr.length/rr.reduce((a,b)=>a+b,0)):null};
}
function weights(id,p,post,breath,bell){
 const at=(x,y,r=84)=>Math.exp(-((p.x-x)**2+(p.y-y)**2)/(2*r*r));
 const ax=at(610,390),base=at(450,197),lung=Math.max(at(307,268,100),at(690,259,100));
 const mass=id==='tamponamento'?.35:1;
 const tone=mass*(.1+.63*at(511,310,134)+.28*ax);
 const murmur=id==='sa'?Math.max(base,at(428,64)*.68,at(555,64)*.55):
  id==='im'?Math.max(ax,at(711,316)*.64)*(post==='laterale'?1.22:.88):0;
 return {tone,bell:!!bell,murmur:murmur*(bell?.53:1)*(breath==='espira'?1.14:breath==='inspira'?.84:1),lung:lung*(bell?.26:1)};
}
function sound(id,beat,w,fs=8000){
 const data=new Float32Array(Math.ceil(fs*.55));
 if(!beat.pump)return data;
 let seed=(13+Math.round((beat.qrs||0)*17))>>>0,soft=0,low=0;
 const fill=id==='fa-rapida'?Math.max(.5,Math.min(1.16,(beat.rr||600)/630)):1;
 const tone=(t,f)=>t<0?0:Math.sin(2*Math.PI*f*t)*Math.exp(-37*t)*(1-Math.exp(-210*t));
 for(let j=0;j<data.length;j++){
  const t=j/fs-beat.s1/1000,d=(beat.s2-beat.s1)/1000,u=t/d;
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;soft=.73*soft+.27*(seed/2147483648-1);
  const env=u<0||u>1?0:id==='sa'?Math.sin(Math.PI*u**1.28):Math.min(1,u*19,(1-u)*18);
  const raw=.60*w.tone*(fill*(tone(t,50)+.24*tone(t-.012,97))+.76*tone(t-d,72)+.16*tone(t-d-.021,110))+w.murmur*soft*env*.76;
  low+=.055*(raw-low);
  data[j]=w.bell?low:raw;
 }
 return data;
}
function audio(){
 let ctx,nodes=new Set();
 function enable(){const AC=root.AudioContext||root.webkitAudioContext;if(!AC)return false;
  if(!ctx)ctx=new AC();ctx.resume().catch(()=>{});return true;}
 function play(data,fs,skip=0,rate=1){
  if(!ctx||skip>=data.length/fs)return;
  const buf=ctx.createBuffer(1,data.length,fs);buf.copyToChannel(data,0);
  const src=ctx.createBufferSource();src.buffer=buf;src.playbackRate.value=rate;src.connect(ctx.destination);
  nodes.add(src);src.onended=()=>{nodes.delete(src);src.disconnect();};src.start(0,skip);
 }
 function stop(){for(const n of nodes)n.stop();nodes.clear();}
 function close(){stop();if(ctx)ctx.close().catch(()=>{});ctx=null;}
 return {enable,play,stop,close,get active(){return !!ctx;}};
}
function overlap(f,r){return f.live&&f.at>=r.at&&f.at<r.at+10000;}
function closest(clips,r){
 const available=clips.filter(a=>a.phase===r.phase&&a.frames.length);
 const weight=a=>a.frames.length+a.frames.filter(f=>overlap(f,r)).length*100;
 return available.sort((a,b)=>weight(b)-weight(a))[0];
}
function sync(clip,r,t,phase){
 if(!clip||phase==null)return null;
 const shared=clip.frames.filter(f=>overlap(f,r));
 const a=shared.reduce((x,f)=>!x||Math.abs(f.at-r.at-t)<Math.abs(x.at-r.at-t)?f:x,null);
 if(a&&Math.abs(a.at-r.at-t)<=70)return {frame:a,delta:Math.round(a.at-r.at-t)};
 const dist=f=>Math.min(Math.abs(f.phase-phase),1-Math.abs(f.phase-phase));
 const frame=clip.frames.reduce((a,b)=>dist(a)<dist(b)?a:b);
 return {frame,delta:null,gap:Math.round(dist(frame)*100)};
}
function review(ctx,r,clip){
 const {$,s,c,btn}=ctx,st={ev:r.seg.events},beats=st.ev.filter(e=>e.kind==='V'&&e.t>=0&&e.t<10000);
 const ecg=r.leads[1]||r.leads.find(Boolean);
 const point=r.tools.point||{x:503,y:315},w=weights(c.id,point,r.post,r.tools.breath,r.tools.bell);
 const pcg=new Float32Array(80000);
 for(const e of beats){
  const wav=sound(c.id,read(st,e.t,r.state),w);
  for(let i=0,j=Math.round(e.t*8);i<wav.length&&j<pcg.length;i++,j++)pcg[j]+=wav[i];
 }
 const chart=(a,h,color,rate,amp)=>{
  let d='';if(!a)return '';
  for(let i=0;i<2000;i++){
   const j=i*rate/200;d+=(i?'L':'M')+i/2+' '+(h-a[Math.floor(j)]*amp).toFixed(2);
  }
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.1"/>`;
 };
 const tags=beats.map(e=>{
  const k=read(st,e.t,r.state);
  return k.pump?`<text x="${(e.t+k.s1)/10}" y="98">1</text><text x="${(e.t+k.s2)/10}" y="98">2</text>${k.pulse?`<path d="M${(e.t+k.delay)/10} 200q5 -44 12 -12l5 12" stroke="#fdc779" fill="none"/>`:''}`:'';
 }).join('');
 const area=$('#vsStage');
 area.innerHTML=`<div class="vs-report"><div class="vs-row">${btn('backreport','‹ Revisione')}<b>Stesso battito · foglio ${r.label}</b>${btn('slow','Ascolta ½×')}</div>
 <p>ECG acquisito. Toni S1 e S2, valvole e polso ricostruiti dagli eventi dello stesso segmento. ${clip?'Eco a tempo condiviso se disponibile entro 70 ms. Altrove viene mostrato lo scarto di fase.':'Nessuna clip confrontabile.'}</p>
 <svg id="vsWaves" viewBox="0 0 1000 216" role="img" aria-label="ECG, fonocardiogramma e polso periferico">
 <g fill="#bfd1d9" font-size="12"><text y="16">ECG ${ecg?root.VisitaECG.names[r.leads.indexOf(ecg)]:'indisponibile'}</text><text y="82">Toni · 1 / 2</text><text y="163">Polso</text>${tags}</g>
 ${chart(ecg,48,'#90efc5',500,23)}${chart(pcg,126,'#81ceff',8000,53)}
 <path id="vsMarker" d="M0 0V216" stroke="white" stroke-width="2"/></svg>
 <input id="vsScrub" aria-label="Tempo sul foglio" type="range" min="0" max="9998" step="2">
 <div class="vs-beat"><div><svg id="vsValve" viewBox="0 0 250 140"></svg><p id="vsExplain"></p></div><div id="vsEchoBeat"></div></div></div>`;
 const scrub=$('#vsScrub');
 function show(){
  const t=+scrub.value,k=read(st,t,r.state);
  $('#vsMarker').setAttribute('transform','translate('+t/10+' 0)');
  const filling=k.pump&&(!k.elapsed||k.elapsed<k.s1||k.elapsed>k.s2+60);
  $('#vsValve').innerHTML=`<path d="M50 24Q4 128 115 131Q221 128 190 24" fill="#792f41" stroke="#dd9699" stroke-width="7"/>
   <path d="M50 25l${filling?6:32} ${filling?43:6}M114 25l${filling?-6:-32} ${filling?43:6} M130 25l${k.eject?5:30} -14 M190 25l${k.eject?-5:-30} -14" stroke="#fff4cc" stroke-width="6" fill="none"/>
   <g font-size="11" fill="currentColor"><text x="60" y="13">Mitrale</text><text x="193" y="13">Aortica</text></g>`;
  $('#vsExplain').textContent=(t/1000).toFixed(3)+' s · '+(!k.pump?'Nessuna eiezione efficace rappresentata. Il segnale elettrico da solo non prova la presenza di polso.':k.eject?'Eiezione. La pressione ventricolare apre l’aortica. '+(k.pulse?'L’onda raggiunge la periferia con ritardo.':'Questo ciclo ha polso periferico non apprezzabile nel modello.'):filling?'Riempimento. La mitrale si apre quando la pressione ventricolare scende sotto quella atriale.':k.elapsed<k.s2?'Inizio della sistole. La chiusura mitralica contribuisce a S1.':'Rilasciamento. La chiusura aortica contribuisce a S2.');
  if(clip&&k.phase!=null){
   const {frame:f,delta,gap}=sync(clip,r,t,k.phase);
   const desc=delta!=null?'Stesso intervallo · scarto '+delta+' ms':'Confronto per fase · scarto '+gap+'% del ciclo';
   $('#vsEchoBeat').innerHTML=`<p>${desc}</p><img src="${f.image}" alt="Fotogramma Eco">${f.spectrum?`<img src="${f.spectrum}" alt="Spettro registrato con il fotogramma">`:''}`;
  }else if(clip)$('#vsEchoBeat').textContent='Fase non determinabile.';
 }
 scrub.value=Math.round((beats[1]?.t||0)+180);scrub.oninput=show;show();
 $('#vsWaves').onclick=e=>{const r=e.currentTarget.getBoundingClientRect();scrub.value=(e.clientX-r.left)*10000/r.width;show();};
 return ()=>pcg;
}
const api={read,windowStats,weights,sound,audio,review,closest,sync};
if(typeof module!=='undefined')module.exports=api;else root.VisitaRitmo=api;
})(globalThis);
