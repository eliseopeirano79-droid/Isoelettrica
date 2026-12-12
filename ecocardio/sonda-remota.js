/* Sonda sperimentale. Solo orientamento relativo, senza segnalazione su server.
   Il punto cutaneo e la finestra appartengono sempre alla console locale. */
(function(root){
'use strict';
const rad=Math.PI/180;
// W3C Device Orientation · rotazioni intrinseche Z, X', Y''.
function matrix({alpha:a,beta:b,gamma:g}){
 if(![a,b,g].every(Number.isFinite))return null;
 const [A,B,G]=[a,b,g].map(x=>Math.cos(x*rad)),[u,v,w]=[a,b,g].map(x=>Math.sin(x*rad));
 return [A*G-u*v*w,-u*B,A*w+u*v*G,u*G+A*v*w,A*B,u*w-A*v*G,-B*w,v,B*G];
}
function angles(z,m){
 const dot=(i,j)=>z[i]*m[j]+z[i+3]*m[j+3]+z[i+6]*m[j+6];
 const fan=Math.asin(Math.max(-1,Math.min(1,dot(2,1))))/rad;
 if(Math.abs(fan)>75)return null;
 return [Math.atan2(-dot(0,1),dot(1,1))/rad,fan,Math.atan2(-dot(2,0),dot(2,2))/rad];
}
function sample(raw,prev){
 if(typeof raw!=='string'||raw.length>110)return null;
 try{
  const a=JSON.parse(raw);
  if(!Array.isArray(a)||a.length!==4||!a.every(Number.isFinite)||!Number.isSafeInteger(a[0])||a[0]<=prev||a.slice(1).some(x=>Math.abs(x)>180))return null;
  return a;
 }catch{return null;}
}
function code(text,type){
 if(!text||text.length>48000)throw Error();
 const sdp=atob(text.trim());
 if(!sdp.startsWith('v=0')||!sdp.includes('m=application ')||/m=(audio|video) /.test(sdp))throw Error();
 return {type,sdp};
}
async function fingerprint(pc){
 const fps=[pc.localDescription,pc.remoteDescription].map(x=>x.sdp.match(/a=fingerprint:sha-256 ([0-9a-f:]+)/i)[1]).sort();
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fps.join('/')));
 return Array.from(new Uint8Array(hash).slice(0,4),n=>n.toString(16).padStart(2,'0')).join(' ').toUpperCase();
}
async function local(pc,desc){
 await pc.setLocalDescription(desc);
 if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
  function done(){clearTimeout(timer);pc.onicegatheringstatechange=null;resolve();}
  const timer=setTimeout(done,4500);
  pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')done();};
 });
 if(!pc.localDescription.sdp.includes('a=candidate:'))throw Error('ice');
 return btoa(pc.localDescription.sdp);
}
function mount(panel,api){
 const bar=panel.querySelector('.eco-strip'),button=document.createElement('button');
 button.type='button';button.id='ecoRemota';button.textContent='Sonda a distanza';bar.append(button);
 const dlg=document.createElement('dialog');
 dlg.className='eco-fixed eco-remote';dlg.setAttribute('aria-labelledby','erTitle');
 dlg.innerHTML=`<h3 id="erTitle">Sonda a due dispositivi · sperimentale</h3>
 <p id="erStatus" role="status"></p><div id="erStart"><button id="erHost">Mostra qui l’Eco</button><button id="erPhone">Usa come sonda</button></div>
 <label id="erDemo"><input type="checkbox"> Prova locale in due finestre dello stesso browser</label>
 <label hidden id="erRead"><span></span><textarea rows="3" maxlength="48000" autocomplete="off" spellcheck="false"></textarea><button id="erApply">Collega</button></label>
 <label hidden id="erWrite"><span></span><textarea rows="3" readonly></textarea><button id="erCopy">Copia codice</button></label>
 <p id="erVerify" hidden>Controlla su entrambi lo stesso codice breve <strong></strong></p>
 <button id="erAllow" hidden></button><button id="erZero" hidden>Ricalibra</button><button id="erClose">Chiudi</button>`;
 document.body.append(dlg);
 const $=s=>dlg.querySelector(s),note=t=>$('#erStatus').textContent=t;
 let pc,dc,host=false,allow=false,origin,initial,seq=0,prev=-1,last=0;
 function stop(){
  const old=pc;pc=null;allow=false;initial=origin=null;
  root.removeEventListener('deviceorientation',move);
  if(dc){dc.onclose=dc.onopen=dc.onmessage=null;dc.close();dc=null;}
  old?.close();dlg.close();
  button.textContent='Sonda a distanza';
  for(const x of dlg.querySelectorAll('textarea'))x.value='';
 }
 function move(e){
  if(!allow||!dc||dc.readyState!=='open'||dc.bufferedAmount>4096)return;
  const m=matrix(e);if(!m)return;
  if(!origin){origin=m;note('Calibrata. Muovi lentamente il telefono. Mantieni aperta questa schermata.');}
  const a=angles(origin,m),now=performance.now();if(!a||now-last<50)return;
  last=now;dc.send(JSON.stringify([++seq,...a.map(x=>Math.round(x*10)/10)]));
 }
 function bind(channel,conn){
  if(conn!==pc||channel.label!=='sonda'||dc){channel.close();return;}
  dc=channel;
  channel.onclose=()=>{if(conn===pc)stop();};
  channel.onmessage=e=>{
   if(!host||!allow||conn!==pc)return;
   const packet=sample(e.data,prev);if(!packet)return;
   const [n,r,f,i]=packet;prev=n;api.orient(initial.rot+r,initial.fan+f,initial.incl+i);
  };
  async function ready(){
   try{
    const token=conn.token||await fingerprint(conn);if(conn!==pc)return;
    $('#erWrite').hidden=$('#erRead').hidden=true;
    $('#erVerify strong').textContent=token;
    $('#erVerify').hidden=$('#erAllow').hidden=false;
    $('#erAllow').textContent=host?'Conferma e ricevi':'Conferma e calibra';
    note(host?'Il tocco sul torace conserva il controllo del punto di appoggio. Agisci sui comandi di angolo per scollegare.':'Tieni il telefono fermo in verticale, con lo schermo verso di te. Questa sarà la posizione neutra.');
   }catch{if(pc===conn)fail();}
  }
  if(channel.readyState==='open')ready();else channel.onopen=ready;
 }
 function fail(err){
  stop();start();
  note(err?.message==='ice'?'Nessun indirizzo di rete disponibile. Usa il tocco o seleziona la prova locale in due finestre.':'Collegamento non riuscito. Riprova sulla stessa rete o continua con il tocco.');
 }
 // Percorso distinto per collaudo su un solo browser. Nessun dato di caso.
 function demo(token){
  if(!/^[a-f0-9]{32}$/.test(token))return fail();
  const bus=new BroadcastChannel('eco-'+token);
  const c={label:'sonda',bufferedAmount:0,readyState:'connecting',send:x=>bus.postMessage(x),
   close(){bus.postMessage('stop');bus.close();}};
  const conn=pc={token:token.slice(-8).toUpperCase(),close(){}};
  bind(c,conn);
  bus.onmessage=e=>{
   if(e.data==='stop')return stop();
   if(c.readyState==='connecting'&&e.data===(host?'join':'ok')){
    if(host)bus.postMessage('ok');
    c.readyState='open';c.onopen();return;
   }
   if(c.readyState==='open')c.onmessage?.(e);
  };
  if(!host)bus.postMessage('join');
 }
 function input(t){$('#erRead').hidden=false;$('#erRead span').textContent=t;}
 function output(t,v){$('#erWrite').hidden=false;$('#erWrite span').textContent=t;$('#erWrite textarea').value=v;}
 async function begin(isHost){
  host=isHost;seq=last=0;prev=-1;
  $('#erStart').hidden=$('#erDemo').hidden=true;
  if($('#erDemo input').checked){
   note('Prova locale sulla stessa origine. Tieni affiancate le due finestre.');
   if(host){
    const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
    demo(token);output('Copia nella seconda finestra',token);
   }else input('Incolla il codice della prima finestra');
   return;
  }
  let conn;
  try{conn=pc=new RTCPeerConnection({iceServers:[]});}catch{return fail();}
  conn.onconnectionstatechange=()=>{if(pc===conn&&['disconnected','failed','closed'].includes(conn.connectionState))stop();};
  if(host){
   bind(conn.createDataChannel('sonda',{ordered:false,maxRetransmits:0}),conn);
   note('Preparo il codice locale…');
   try{
    const offer=await local(conn,await conn.createOffer());if(conn!==pc)return;
    output('1 · Copia sul telefono',offer);input('3 · Incolla la risposta del telefono');
    note('Apri Eco → Sonda a distanza sul telefono e scegli «Usa come sonda». Scambia i codici soltanto con il tuo dispositivo.');
   }catch(err){if(pc===conn)fail(err);}
  }else{
   conn.ondatachannel=e=>bind(e.channel,conn);input('1 · Incolla il codice della console');
   note('Prima collega la console, poi consenti il sensore solo dopo aver verificato il codice breve.');
  }
 }
 $('#erHost').onclick=()=>begin(true);$('#erPhone').onclick=()=>begin(false);
 $('#erApply').onclick=async()=>{
  const conn=pc;$('#erRead').hidden=true;
  if($('#erDemo input').checked)return demo($('#erRead textarea').value.trim());
  try{
   await conn.setRemoteDescription(code($('#erRead textarea').value,host?'answer':'offer'));
   if(conn!==pc)return;
   if(!host){
    const ans=await local(conn,await conn.createAnswer());if(conn!==pc)return;
    output('2 · Copia la risposta sulla console',ans);
   }else $('#erWrite').hidden=true;
   if($('#erVerify').hidden)note('In attesa dell’altro dispositivo. Se la rete blocca la connessione puoi usare il tocco.');
  }catch(err){if(conn===pc)fail(err);}
 };
 $('#erCopy').onclick=async()=>{
  const t=$('#erWrite textarea');t.select();
  try{await navigator.clipboard.writeText(t.value);}catch{note('Copia manualmente il codice selezionato.');}
 };
 $('#erAllow').onclick=async()=>{
  const conn=pc;
  if(host){
   const pose=api.pose();if(!pose){note('Attendi il caricamento del cuore.');return;}
   initial=pose.base;allow=true;dlg.close();button.textContent='Scollega sonda';
  }else{
   try{
    const sensor=root.DeviceOrientationEvent;
    if(!sensor||sensor.requestPermission&&await sensor.requestPermission()!=='granted')throw Error();
    if(conn!==pc)return;
    allow=true;$('#erAllow').hidden=true;$('#erZero').hidden=false;
    note('In attesa di un orientamento valido. Se manca, usa i comandi sullo schermo.');
    root.addEventListener('deviceorientation',move);
   }catch{note('Sensore non disponibile o permesso negato. Usa il tocco sulla console.');}
  }
 };
 $('#erZero').onclick=()=>{origin=null;note('Mantieni fermo il telefono nella nuova posizione neutra.');};
 function start(){
  const supported=root.isSecureContext&&root.RTCPeerConnection&&root.crypto?.subtle;
  $('#erStart').hidden=!supported;
  $('#erDemo').hidden=!supported||!root.BroadcastChannel;
  for(const id of ['Read','Write','Verify','Allow','Zero'])$('#er'+id).hidden=true;
  note(supported?'Usa la stessa rete e una pagina sicura su entrambi. Scambia i codici con copia e incolla privato. Contengono dati di connessione. Viaggiano solo gli angoli della sonda.':'Servono HTTPS e WebRTC. Usa i controlli manuali.');
  dlg.showModal();
 }
 $('#erClose').onclick=stop;dlg.oncancel=stop;
 button.onclick=()=>pc?stop():start();
 root.addEventListener('pagehide',stop);
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&allow)stop();});
 panel.addEventListener('input',e=>{if(allow&&['ecoRot','ecoInc','ecoFan','ecoVistaAttiva'].includes(e.target.id))stop();},true);
 panel.addEventListener('click',e=>{if(allow&&e.target.closest('#ecoZero,#ecoIndietro,#ecoPausa,#ecoAllena,#ecoViste'))stop();},true);
 return stop;
}
const api={angles,matrix,sample,code,mount};
if(typeof module!=='undefined')module.exports=api;else root.EcoRemota=api;
})(globalThis);
