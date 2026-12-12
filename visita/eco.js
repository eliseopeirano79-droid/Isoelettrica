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
   s.pose=api.pose();if(recording)stop();
  }
  api?.visible(on);
 }
 function dispose(){clearInterval(waitId);api?.visible(false);api=null;}
 function open(){
  $('#vsStage').innerHTML=`<div class="vs-row vs-echo-tools">${btn('letto','‹ Letto')}${btn('clip','Registra clip','hot')}${btn('frame','Salva taglio')}${btn('archive','Archivio · '+s.clips.length)}<output id="vsClipState"></output></div>`;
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
     rate:val?.fc||s.state.ecg[1]?.hr||70,grade:val?.grado,effusion,offset:s.variant===2?-12:10,exam:s.mode===2,pose:s.pose});
   if(!ok)return;
   clearInterval(waitId);api=test;api.visible(live);
   if($('#vsClipState'))$('#vsClipState').textContent='Atlante generico · '+(val||effusion?'morfologia di scenario':'anatomia di riferimento, lesione non simulata');
  },150);
 }
 function capture(){
  if(!api)return null;
  const f=api.frame();if(!f)return null;
  s.pose=f.pose;return {...f,at:s.ms};
 }
 function start(){
  if(!api||s.paused)return notice('Attendi il caricamento e riprendi il tempo clinico.');
  if(recording)return stop();
  api.play();recording={at:s.ms,phase:s.phase,frames:[],n:0,last:null};
  lastFrame=-1;$('[data-do=clip]').textContent='Termina clip';
 }
 function tick(k){
  if(!api||!live)return;
  if(!k.pump){api.clock(0,null);if($('#vsClipState'))$('#vsClipState').textContent='Meccanica non simulata in questo stato. Immagine di riferimento.';return;}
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
  a.quality=first.quality;a.pose=first.pose;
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
    <h3>${i+1} · ${fmt(clip.at)}</h3><div id="vsClip${i}"></div>
    <input type="range" min="0" max="${clip.frames.length-1}" value="0" aria-label="Fotogramma clip ${i+1}" data-cine="${i}">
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
 function action(cmd,i){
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
 function report(){
  return (s.clips.length?'<h3>Qualità dei tagli</h3>':'')+s.clips.map((a,i)=>`<p>${i+1} · ${a.quality.msg} ${a.quality.ok?'':a.quality.hint}</p>`).join('')+
  (['tamponamento','stabile'].includes(c.id)?'<p>La falda è illustrata con uno spessore assegnato. Collasso diastolico, variazioni respiratorie del flusso e pressioni pericardiche non sono simulati.</p>':'');
 }
 return {open,visible,tick,dispose,action,report};
}
root.VisitaEco={create};
})(window);
