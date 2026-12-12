(function(root){
'use strict';
function create(ctx){
 const {s,c,$,go,btn,log,notice,fmt}=ctx;
 let api,recording,waitId,lastFrame=-1,live=false;
 function visible(on){
  live=on;
  if(!ctx.eco)return;
  ctx.eco.hidden=!on&&ctx.page!=='eco';
  if(!on&&api){
   s.pose=api.pose();s.probe=s.pose?.body;if(recording)stop();
  }
  api?.visible(on);
 }
 function dispose(){clearInterval(waitId);api?.visible(false);api=null;}
 function open(){
  $('#vsStage').innerHTML=`<div class="vs-row vs-echo-tools">${btn('letto','‹ Letto')}${btn('probe','Appoggio')}${btn('clip','Registra clip','hot')}${btn('frame','Salva taglio')}${btn('archive','Archivio · '+s.clips.length)}<output id="vsClipState"></output></div>`;
  if(ctx.eco){ctx.eco.hidden=false;api?.visible(live);return;}
  const frame=document.createElement('iframe');ctx.eco=frame;
  frame.title='Ecografo al letto';frame.className='vs-echo';
  frame.src='ambulatorio-eco.html#visita';$('.vs-area').appendChild(frame);
  $('#vsClipState').textContent='Preparazione del modello…';
  let tries=0;
  clearInterval(waitId);
  waitId=setInterval(()=>{
   if(!ctx.eco||++tries>350){clearInterval(waitId);if($('#vsClipState'))$('#vsClipState').textContent='Modello non disponibile. Ritorna al letto.';return;}
   const test=frame.contentWindow?.ISO_ECO?.pratica;
   if(!test)return;
   const val=root.ISO_AMBULATORIO.casi[c.id],effusion=['tamponamento','stabile'].includes(c.id)&&!s.phase;
   const ok=test.open({view:val?.vista||'a4c',lesion:val?c.id:'',valve:c.id==='sa'?'aortica':c.id==='im'?'mitrale':'',
     rate:val?.fc||s.state.ecg[1]?.hr||70,grade:val?.grado,effusion,offset:s.variant===2?-12:10,exam:s.mode===2,pose:s.pose,
     measurements:s.contours?.[s.phase],
     measure:data=>{
      s.contours??={};s.contours[s.phase]=data;
      log('Simpson biplano',Object.keys(data).length+' contorni dello studente','eco');ctx.save();
     }});
   if(!ok)return;
   clearInterval(waitId);api=test;api.visible(live);
   if($('#vsClipState'))$('#vsClipState').textContent='Atlante generico · '+(val||effusion?'morfologia di scenario':'anatomia di riferimento, lesione non simulata');
  },150);
 }
 function capture(){
  if(!api)return null;
  const f=api.frame();if(!f)return null;
  s.pose=f.pose;
  const live=!f.pose.pause&&s.state.pz.polso!==false;
  if(live&&['tamponamento','stabile'].includes(c.id)){
   const beat=root.VisitaRitmo.read(ctx.stream,3000+s.ms-s.epoch,s.state);
   f.timing={elapsed:beat.elapsed,s1:beat.s1,s2:beat.s2};
  }
  return {...f,at:s.ms,live};
 }
 function start(){
  if(!api||s.paused)return notice('Attendi il caricamento e riprendi il tempo clinico.');
  if(recording)return stop();
  api.play();recording={at:s.ms,phase:s.phase,frames:[],n:0,last:null};
  lastFrame=-1;$('#vsClipState').textContent='Registrazione in corso…';$('[data-do=clip]').textContent='Termina clip';
 }
 function tick(k){
  if(!api||!live)return;
  if(!k.pump){api.clock(0,null);if(recording)stop();if($('#vsClipState'))$('#vsClipState').textContent='Meccanica non simulata in questo stato. Immagine di riferimento.';return;}
  api.clock(k.phase,k.rr>0?Math.round(60000/k.rr):null);
  if(!recording)return;
  if(k.qrs!=null&&k.qrs!==recording.last){
   if(recording.last!=null)recording.n++;
   recording.last=k.qrs;
  }
  if(s.ms-lastFrame>=85){
   const f=capture();if(f){recording.frames.push(f);lastFrame=s.ms;}
   if($('#vsClipState'))$('#vsClipState').textContent=recording.frames.length+' fotogrammi · '+recording.n+' cicli';
  }
  if(recording.n>=3||recording.frames.length>=48||s.ms-recording.at>9000)stop();
 }
 function store(a){
  const first=a.frames[0];if(!first)return notice('Nessun fotogramma disponibile.');
  const good=a.frames.filter(f=>f.quality.ok).length;
  const worst=a.frames.find(f=>!f.quality.ok);
  a.quality={...(worst?.quality||first.quality),ok:good===a.frames.length,
   short:a.frames.some(f=>f.quality.short),msg:good+' / '+a.frames.length+' fotogrammi adeguati. '+(worst||first).quality.msg};
  a.pose=first.pose;
  a.peak=a.frames.reduce((best,f,i)=>{
   const v=Math.max(0,...f.samples.map(Math.abs));
   return v>best.speed?{speed:v,index:i}:best;
  },{speed:0,index:a.frames.length-1});
  s.clips.push(a);log('Acquisizione Eco',a.frames.length+' fotogrammi · '+first.mode,'eco');ctx.save();
  if($('#vsClipState'))$('#vsClipState').textContent='Salvataggio · '+a.frames.length+' fotogrammi';
  if($('[data-do=archive]'))$('[data-do=archive]').textContent='Archivio · '+s.clips.length;
 }
 function stop(){
  const a=recording;recording=null;if(!a)return;
  store(a);if($('[data-do=clip]'))$('[data-do=clip]').textContent='Registra clip';
 }
 function archive(){
  const box=$('#vsStage');
  box.innerHTML=`<div class="vs-report"><h2>Archivio Eco</h2>${btn('eco','‹ Ultima posa')} ${btn('letto','Paziente')}
   <p>${s.clips.length?'Confronta le regolazioni e l’allineamento prima di interpretare.':'Nessuna acquisizione.'}</p><div class="vs-pair">${s.clips.map((clip,i)=>`<figure>
    <h3>${i+1} · ${fmt(clip.at)}</h3>${clip.frames.length>1&&clip.frames[0].spectrum?'<p>'+ (clip.peak?.speed?'Massimo assiale campionato '+clip.peak.speed.toFixed(2)+' m/s':'Nessun flusso intercettato nei campioni')+' · '+clip.frames.length+' fotogrammi</p>':''}<div id="vsClip${i}"></div>
    <input type="range" min="0" max="${clip.frames.length-1}" value="${clip.peak?.index??0}" aria-label="Fotogramma clip ${i+1}" data-cine="${i}">
    ${btn('restore-'+i,'Riprendi da qui')} ${clip.frames.length>1?btn('play-'+i,'Riproduci ½×'):''}
   </figure>`).join('')}</div></div>`;
  box.querySelectorAll('[data-cine]').forEach(el=>{
   el.oninput=()=>{
    const f=s.clips[el.dataset.cine].frames[el.value],v=f.pose,peak=f.samples.length?Math.max(...f.samples.map(Math.abs)):null;
    $('#vsClip'+el.dataset.cine).innerHTML=`<img src="${f.image}" alt="Fotogramma ${+el.value+1}">${f.spectrum?`<img src="${f.spectrum}" alt="Doppler">`:''}
      <p>${f.mode} · fase ${Math.round(100*f.phase)}% · ventaglio ${v.base.fan}° · rotazione ${v.base.rot}° ${peak!=null?' · |v| '+peak.toFixed(2)+' m/s':''}${v.color?' · scala '+v.settings.scale+' cm/s · guadagno '+v.settings.gain:''}</p>`;
   };el.oninput();
  });
  $('aside').innerHTML='<h3>Confronto</h3><label>Quale parametro è cambiato?<textarea id="vsDoppler" rows="5"></textarea></label>'+btn('plan','Decisioni');
  $('#vsDoppler').value=s.notes.doppler||'';$('#vsDoppler').oninput=e=>s.notes.doppler=e.target.value;
 }
 function contact(){
  if(!api)return notice('Attendi il caricamento.');
  s.probe=api.pose()?.body;go('probe');
  $('#vsStage').innerHTML='<svg class="vs-map" tabindex="0" role="application" aria-label="Appoggio della sonda sul torace" viewBox="0 0 1000 680"></svg>';
  const svg=$('.vs-map');
  $('aside').innerHTML='<h3>Appoggio sul torace</h3><p>Tocca la cute oppure usa le frecce e Invio. Il piano segue la curvatura. La rotazione resta regolabile dall’ecografo. Il cuore interno è quello dell’atlante.</p>'+btn('eco','Riprendi Eco','hot')+' '+btn('letto','Torna al letto')+'<output id="vsCoupling"></output>';
  const state={...s,tip:s.probe,ribs:true};
  root.VisitaMappa.mount(svg,state,()=>{
   const p=state.tip;
   if(!api.contact(p)){$('#vsCoupling').textContent='Contatto fuori dalla superficie esplorabile.';return;}
   s.probe=p;s.pose=api.pose();
   $('#vsCoupling').textContent='Appoggio trasferito.';
   const f=api.frame();
   if(f)$('#vsCoupling').innerHTML+='<img style="width:100%" alt="Settore nel punto indicato" src="'+f.image+'">';
  },'probe');
 }
 function action(cmd,i){
  if(cmd==='probe')contact();
  if(cmd==='archive'){go('archive');archive();}
  if(cmd==='clip')start();
  if(cmd==='frame'){
   const f=capture();if(f)store({at:s.ms,phase:s.phase,frames:[f]});else notice('Attendi il caricamento dell’ecografo.');
  }
  if(cmd==='restore'){
   const pose=s.clips[i].frames[$('[data-cine="'+i+'"]').value].pose;
   go('eco');if(api)api.resume(pose);else s.pose=pose;
  }
  if(cmd==='play'){
   const a=s.clips[i],el=$('[data-cine="'+i+'"]');
   let j=0;
   function advance(){
    if(!el.isConnected||j>=a.frames.length)return;
    el.value=j;el.oninput();j++;
    if(j<a.frames.length)setTimeout(advance,Math.max(20,(a.frames[j].at-a.frames[j-1].at)*2));
   }advance();
  }
 }
 function planes(a){
  const n=a.pose.plane.n,r=a.pose.reference.n;
  const deg=Math.acos(Math.min(1,Math.abs(n.reduce((sum,v,i)=>sum+v*r[i],0))))*180/Math.PI;
  const offset=a.pose.plane.o.map((v,i)=>v-a.pose.reference.o[i]);
  const signed=offset.reduce((sum,v,i)=>sum+v*r[i],0);
  const marker=100+Math.max(-72,Math.min(72,signed*70));
  return '<svg viewBox="0 0 200 92" style="max-width:320px;display:block" role="img" aria-label="Confronto angolare dei piani"><path d="M100 6V85" stroke="#279e85" stroke-width="4"/><path d="M'+marker+' 6V85" stroke="#e99646" stroke-width="3" transform="rotate('+deg+' '+marker+' 45)"/></svg><small>Verde · riferimento. Arancio · acquisito. Angolo fra i piani '+deg.toFixed(1)+'°. Scostamento schematizzato, senza scala anatomica.</small>';
 }
 function volumes(){
  return Object.entries(s.contours||{}).map(([phase,data])=>{
   const volume=ctx.eco?.contentWindow?.EcoSimpson?.volume||root.EcoSimpson.volume;
   const td=volume(data['a4c-d'],data['a2c-d']),ts=volume(data['a4c-s'],data['a2c-s']);
   const msg=Object.entries(data).map(([k,v])=>'<p>'+k.toUpperCase()+' · '+v.area.toFixed(1)+' cm² · '+v.quality.msg+'</p>').join('');
   const complete=td>0&&ts>0&&ts<td,ok=complete&&Object.values(data).every(v=>v.quality.ok);
   const detail=complete?'Telediastole '+td.toFixed(1)+' mL · telesistole '+ts.toFixed(1)+' mL · frazione di eiezione '+Math.round(100*(1-ts/td))+'%.':'Serie incompleta o fasi da verificare.';
   return '<h3>Contorni dello studente · fase clinica '+(+phase+1)+'</h3>'+msg+'<p>'+detail+(ok?' Controllo geometrico superato.':' Risultato da non usare per concludere.')+'</p>';
  }).join('');
 }
 function pericardium(){
  if(!['tamponamento','stabile'].includes(c.id))return '';
  const captured=s.clips.filter(a=>a.phase===0).flatMap(a=>a.frames.filter(f=>f.timing?.elapsed!=null));
  const help='<h3>Liquido e riempimento</h3><p>Entra sangue nelle camere destre quando il gradiente di pressione lo permette. Se la pressione pericardica supera quella interna, una parete può introflettersi. Confronta la pressione arteriosa con il reperto dinamico e con la storia.</p>';
  if(!captured.length)return help+'<p>Falda assegnata. Per il confronto temporale registra una clip in movimento prima di un intervento. Un fermo immagine non permette di valutare il ciclo.</p>';
  return help+'<p>Ricostruzione didattica separata dal B-mode. L’atrio destro può introflettersi in sistole ventricolare, il ventricolo destro all’inizio della diastole. Lo schema mostra un esempio possibile e dipende dal caso. Pressioni, flussi respiratori e soglie diagnostiche non sono calcolati.</p>'+
    '<label>Scorri i fotogrammi acquisiti<input type="range" min="0" max="'+(captured.length-1)+'" value="0" id="vsPeriTime"></label><div class="vs-beat" id="vsPeri"></div>';
 }
 function interactive(){
  const slider=$('#vsPeriTime');if(!slider)return;
  const frames=s.clips.filter(a=>a.phase===0).flatMap(a=>a.frames.filter(f=>f.timing?.elapsed!=null));
  slider.oninput=()=>{
   const f=frames[+slider.value],{elapsed:t,s1,s2}=f.timing;
   const sys=t>=s1&&t<s2,early=t>=s2&&t<s2+100;
   const stress=c.id==='tamponamento';
   const ad=stress&&sys,vd=stress&&early;
   const phase=sys?'Sistole ventricolare':early?'Inizio della diastole':'Altra fase del ciclo';
   $('#vsPeri').innerHTML=`<img src="${f.image}" alt="Fotogramma al momento scelto"><div><p>${fmt(f.at)} · ${Math.round(t)} ms dal QRS · ${phase}</p>
   <svg viewBox="0 0 310 176" role="img" aria-label="Schema delle camere destre">
    <rect x="7" y="12" width="296" height="136" rx="60" fill="#14436a" stroke="#90cdea" stroke-width="2"/>
    <g fill="#398399" stroke="#f8c697" stroke-width="8" stroke-linejoin="round"><path d="M142 49Q41 ${ad?122:0} 35 81T142 114Z"/>
    <path d="M154 49Q235 ${vd?128:0} 276 80Q217 147 154 114Z"/></g>
    <g fill="white" text-anchor="middle" font-size="16"><text x="95" y="96">AD</text><text x="206" y="96">VD</text></g>
    <text x="155" y="170" fill="currentColor" text-anchor="middle" font-size="14">Stessa falda illustrata</text></svg>
   <p>${ad?'Introflessione atriale destra':vd?'Introflessione ventricolare destra':'Nessuna introflessione in questo istante dello schema'}.</p></div>`;
  };slider.oninput();
 }
 function report(){
  return volumes()+(s.clips.length?'<h3>Qualità dei tagli</h3>':'')+s.clips.map((a,i)=>`<p>${i+1} · ${a.quality.msg} ${a.quality.ok?'':a.quality.hint}</p>${planes(a)}`).join('')+
  pericardium();
 }
 return {open,visible,tick,dispose,action,report,interactive};
}
root.VisitaEco={create};
})(window);
