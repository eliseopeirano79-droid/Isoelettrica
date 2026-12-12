(function(root){
'use strict';
const R=root.VisitaRitmo,P=root.VisitaPercorsi,E=root.VisitaECG,esc=root.ISO_APP.esc;
function create(ctx){
 const {s,c,$,go,btn,log,fmt,notice,posture}=ctx;
 const audio=R.audio(),t=s.tools,q=s.known;
 s.listens??=[];s.measure??={};s.extensions??=[];s.labs??=[];
 const echo=root.VisitaEco?.create(ctx);
 const tabs=[['exam','Esame'],['listen','Ascolta'],['eco','Eco'],['plan','Decisioni']];
 let lastV,lastPulse,prevDraw=0,replay,lung=0,quote,reviewUntil=0;
 const time=()=>3000+s.ms-s.epoch;
 const stats=()=>R.windowStats(ctx.stream,time(),s.state,Math.min(time(),10000));
 const weights=()=>R.weights(c.id,s.tip||{x:490,y:280},s.post,t.breath,t.bell);
 function hush(){
  if(!quote)return;
  quote.cap.textContent=quote.u.text;quote=null;root.speechSynthesis?.cancel();
 }
 function silence(){replay?.stop();if(ctx.page!=='beat')replay=null;audio.close();hush();reviewUntil=0;}
 function visible(on,page){silence();echo?.visible(on&&page==='eco');}
 function say(line,greeting=false){
  hush();
  const cap=$(greeting?'#vsGreeting':'#vsSpeech');
  if(!cap||!line||line.startsWith('La persona')||!t.speaking||!root.speechSynthesis||s.state.pz.cosc==='incosciente')return;
  const voice=root.speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith('it'));
  if(!voice)return notice('Voce italiana locale assente. Continua con i sottotitoli.');
  const u=new SpeechSynthesisUtterance(line);u.voice=voice;u.rate=s.state.fr>22?.8:1;
  quote={u,cap};
  u.onboundary=e=>{
   if(quote?.u!==u||!cap.isConnected||e.name!=='word')return;
   const i=e.charIndex,j=i+(e.charLength||line.slice(i).match(/^\S+/)?.[0].length||1);
   const mark=document.createElement('mark');mark.textContent=line.slice(i,j);
   cap.replaceChildren(line.slice(0,i),mark,line.slice(j));
   s.parlaFino=s.ms+700;
  };
  u.onend=u.onerror=()=>{if(quote?.u===u){cap.textContent=line;quote=null;s.parlaFino=s.ms;}};
  root.speechSynthesis.speak(u);
 }
 function tick(dt,at){
  const k=R.read(ctx.stream,at,s.state);
  if(k.qrs!=null&&k.qrs!==lastV){
   lastV=k.qrs;

   if(ctx.page==='listen'&&audio.active&&s.tip&&s.ms>=reviewUntil)audio.play(R.sound(c.id,k,weights()),8000,k.elapsed/1000);
  }
  if(k.pulse&&k.elapsed>=k.delay&&lastPulse!==k.qrs){lastPulse=k.qrs;ctx.body?.battito();}
  if(ctx.page==='listen'&&audio.active&&s.tip&&s.ms>=reviewUntil&&s.state.fr&&s.ms>=lung){
   const data=new Float32Array(2000),breath=Math.sin(s.ms/60000*s.state.fr*2*Math.PI),a=weights().lung*(.013+.033*Math.max(0,breath));
   const rand=root.ECG.rng(s.seed+Math.floor(s.ms));
   for(let i=1;i<data.length;i++)data[i]=.63*data[i-1]+a*(rand()-.5)*Math.sin(Math.PI*i/data.length);
   audio.play(data,8000);lung=s.ms+240;
  }
  if(t.monitor&&s.ms-prevDraw>90){
   prevDraw=s.ms;const hr=stats().rate,cv=$('#vsMonitor');
   if(cv){
    const g=cv.getContext('2d');g.clearRect(0,0,800,154);g.strokeStyle='#89f7bd';g.lineWidth=2;g.beginPath();
    const vec=[],out=[];
    for(let i=0;i<800;i++){
     const tm=at-(800-i)*4;ctx.stream.vec(tm,vec);ctx.stream.leads(tm,vec,out);g.lineTo(i,98-out[1]*46);
    }
    g.stroke();g.font='19px system-ui';g.fillStyle='#beffda';g.fillText('II    '+(hr??'—')+' /min   ·   monitor 3 elettrodi',10,24);
   }
   if(ctx.page==='letto')ctx.body?.vitali({fc:hr,spo2:t.ox&&s.state.pz.polso!==false?s.state.spo2:null});
  }
  for(const a of s.labs)if(!a.ready&&a.due<=s.ms){
   a.ready=true;log(a.label+' · prelievo o richiesta '+fmt(a.at),a.value,'referto');if(a.key!=='k'||a.phase==null||a.phase===s.phase)q[a.key]=a.value;notice('Disponibile · '+a.label);
   if(ctx.page==='plan')plan();
  }
  countTick();echo?.tick(k);
 }
 function bed(){
  return `<details><summary>Postura e voce</summary><div class="vs-row">${positions()}${btn('voice',t.speaking?'Disattiva voce':'Voce locale')}</div></details>`;
 }
 const positions=()=>[['supino','Supino'],['semi','Semiseduto'],['seduto','Seduto'],['laterale','Fianco sinistro']].map(([key,l])=>btn('post-'+key,l,s.post===key?'chosen':'')).join('');
 function result(key,label,value,quality='misurato'){
  const old=s.measure[key];
  const type=old?'controllo':'misura';
  s.measure[key]={at:s.ms,label,value,quality,phase:s.phase};q[key]=value;
  log(label,value+' · '+quality,type);
  s.log.at(-1).reliable=!/non attendibile|inattendibile|non affidabile|inadeguato|artefatto/.test(quality);
 }
 function exam(){
  $('#vsStage').innerHTML=`<div class="vs-report"><div class="vs-tag">ESAME AL LETTO</div><h2>Osserva e misura</h2>
  ${t.monitor?'<canvas width="800" height="154" id="vsMonitor" aria-label="Monitor continuo in derivazione II"></canvas>':''}
  <div class="vs-row">${btn('measure-cosc','Valuta coscienza')}${btn('measure-resp','Osserva il respiro')}${btn('measure-skin','Esplora cute e collo')}${btn('measure-chest','Palpa il torace')}</div>
  <h3>Circolo e ossigenazione</h3>
  ${btn('arm','Posiziona gli strumenti sul braccio','hot')}
  <p>Oppure usa le misure con posizionamento assistito.</p>
  <div class="vs-row">${btn('measure-polso','Palpa il polso')}${btn('measure-ox','Saturimetro al dito')}${btn('measure-monitor',t.monitor?'Scollega monitor':'Collega monitor · 3 elettrodi')}</div>
  <h3>Pressione arteriosa</h3><div class="vs-row">
  ${btn('measure-circ','Misura circonferenza')}<select data-native aria-label="Bracciale" id="vsCuff"><option>22–26 cm</option><option>27–34 cm</option><option>35–44 cm</option></select>
  <select data-native id="vsLevel" aria-label="Posizione del braccio"><option>Braccio all’altezza del cuore</option><option>Braccio non sostenuto</option></select>
  ${btn('measure-pa','Applica e misura')}</div>
  <div class="vs-row">${positions()}</div>${btn('listen','Ausculta →','hot')} ${btn('plan','Esami e decisioni')}</div>`;
  $('#vsCuff').selectedIndex=t.cuff??1;$('#vsLevel').selectedIndex=t.level||0;
  $('#vsCuff').onchange=e=>t.cuff=e.target.selectedIndex;$('#vsLevel').onchange=e=>t.level=e.target.selectedIndex;
  $('aside').innerHTML=`<h2>Rilievi</h2>${Object.keys(s.measure).length?'':'<p>Nessun dato ancora raccolto.</p>'}
   ${Object.values(s.measure).sort((a,b)=>b.at-a.at).map(m=>`<article><b>${m.label}</b><br>${esc(m.value)}<small>${fmt(m.at)} · ${m.phase!==s.phase?'stato precedente':m.quality}</small><hr></article>`).join('')}`;
 }
 const instrument={pa:'Bracciale',ox:'Saturimetro',polso:'Polso radiale'};
 function onArm(){
  t.places??={};t.instrument??='pa';t.side??='dx';
  const key=t.instrument;
  $('#vsStage').innerHTML='<svg class="vs-map" tabindex="0" role="application" aria-label="Arto superiore. Appoggia lo strumento con un tocco oppure usa i tasti freccia."></svg>';
  $('aside').innerHTML=`<h2>Arto superiore</h2>
   <div class="vs-row">${['dx','sx'].map((a,i)=>btn('side-'+a,i?'Sinistro':'Destro',t.side===a?'chosen':'')).join('')}</div>
   <div class="vs-row">${Object.keys(instrument).map(a=>btn('hand-'+a,instrument[a],key===a?'chosen':'')).join('')}</div>
   <p>Scegli lo strumento e tocca o trascina sull’arto. Con la tastiera usa le frecce sulla figura.</p>
   ${key==='pa'?`<label>Taglia <select data-native id="vsArmCuff"><option>22–26 cm</option><option>27–34 cm</option><option>35–44 cm</option></select></label>
   <label>Postura <select data-native id="vsArmLevel"><option>All’altezza del cuore</option><option>Non sostenuto</option></select></label>
   <p>Circonferenza · ${s.measure.circ?.value||'da misurare in Esame'}</p>`:''}
   <div class="vs-row">${btn('sample',key==='polso'?'Palpa qui':'Misura qui','hot')}${btn('offarm','Rimuovi')}${btn('exam','‹ Esame')}</div>
   <output id="vsReading" aria-live="polite"></output>`;
  if(key==='pa'){
   $('#vsArmCuff').selectedIndex=t.cuff??1;$('#vsArmLevel').selectedIndex=t.level||0;
   $('#vsArmCuff').onchange=e=>{t.cuff=e.target.selectedIndex;onArm();};
   $('#vsArmLevel').onchange=e=>{t.level=e.target.selectedIndex;onArm();};
  }
  root.VisitaMappa.arm($('.vs-map'),s,key,()=>{$('#vsReading').textContent='';});
 }
 function sample(){
  const k=t.instrument,p=t.places[k],out=$('#vsReading');
  if(p?.side!==t.side){out.textContent='Appoggia lo strumento su questo arto.';return;}
  log('Posizione · '+instrument[k],p.side+' · '+p.x+', '+p.y+' sulla mappa','strumento');
  if(root.VisitaMappa.armSite(p,k))measure(k,true);
  else{
   if(k==='ox')t.ox=false;
   result(k,instrument[k],'La sede non consente una misura interpretabile','non attendibile');
  }
  const m=s.measure[k];
  out.textContent=fmt(m.at)+' · '+m.value+' · '+m.quality;
 }
 function measure(key,manual=false){
  const v=s.state,st=stats(),pulse=v.pz.polso!==false&&st.pulse>0;
  const size=[1,2,2,1,1,0,2,1][(s.index+s.variant*5)%8];
  switch(key){
   case 'cosc':result(key,'Coscienza',({incosciente:'Nessuna risposta',confuso:'Risponde con difficoltà',sofferente:'Vigile, sofferente'})[v.pz.cosc]||'Vigile');break;
   case 'resp':result(key,'Respiro',v.fr?v.fr+' atti/min':'Non respira normalmente');break;
   case 'skin':result(key,'Ispezione',(({pallido:'Pallore',cianosi:'Colorito cianotico'})[v.pz.cute]||'Colorito abituale')+(v.pz.sudore?' · sudorazione':'')+(['tamponamento','embolia'].includes(c.id)&&!s.phase?' · giugulari turgide':''),'osservato');break;
   case 'chest':result(key,'Palpazione',c.id==='parete'?'Il dolore si riproduce alla pressione parasternale.':'Dolore locale non evocato.');break;
   case 'polso':result(key,'Polso',!pulse?'Non apprezzabile':(st.pulse<3?'Pochi cicli, ripeti la palpazione':st.irregular?'Irregolare':'Regolare')+(c.id==='tamponamento'&&!s.phase?' · più debole in inspirazione':'')+' · '+st.pulse+' pulsazioni'+(t.monitor?' e '+st.count+' complessi sul monitor':'')+' in '+(Math.min(10,time()/1000)).toFixed(1)+' s');break;
   case 'ox':t.ox=true;result(key,'Saturazione periferica',!pulse?'Nessuna onda pulsatile':v.spo2==null?'Valore non disponibile':v.spo2+' %',pulse&&v.spo2!=null?'saturimetro':'non attendibile');break;
   case 'monitor':t.monitor=!t.monitor;posture();result(key,'Monitor',t.monitor?(st.rate?st.rate+' /min':'Frequenza non disponibile'):'Scollegato','ritmo elettrico');break;
   case 'circ':result(key,'Circonferenza del braccio',[25,31,38][size]+' cm','dato simulato');break;
   case 'pa':{
    const good=(t.cuff??1)===size&&!t.level;
    result(key,'Pressione arteriosa',!good?'Ricontrolla taglia e posizione':!pulse?'Non rilevabile':v.pa+' mmHg',good?'bracciale':'non attendibile');break;
   }
  }
  if(!manual)exam();
 }
 // I conteggi cadono nella stessa finestra temporale chiusa a sinistra.
 // Una pulsazione successiva al bordo destro appartiene al periodo seguente.
 let pendingCount=null;
 s.counts??=[];
 function beginCount(){
  if(s.paused)return notice('Riprendi il tempo clinico.');
  if(!t.monitor||s.measure.polso?.phase!==s.phase||s.measure.polso.quality==='non attendibile')
   return notice('Collega il monitor e cerca il polso in Esame prima del confronto.');
  if(!s.tip||weights().tone<.15)return notice('Scegli una sede in cui ascoltare il cuore.');
  if(pendingCount)return;
  pendingCount={at:s.ms,phase:s.phase,point:{...s.tip},post:s.post,weights:weights()};
  notice('Confronto in corso. Mantieni la sede per dieci secondi.');
 }
 function countTick(){
  if(!pendingCount)return;
  const a=pendingCount,left=a.at+10000-s.ms;
  if(ctx.page!=='listen'||!$('#vsCount')||!t.monitor||a.phase!==s.phase||a.point.x!==s.tip?.x||a.point.y!==s.tip?.y||a.post!==s.post){
   pendingCount=null;notice('Confronto interrotto. Ripeti con strumenti e sede invariati.');return;
  }
  if(left>0){$('#vsCount').textContent='Acquisizione · '+Math.ceil(left/1000)+' s';return;}
  const start=3000+a.at-s.epoch,st=R.windowStats(ctx.stream,start+10000,s.state);
  for(const k of ['vs','tones','radial'])a[k]=st[k].map(u=>u-start);
  pendingCount=null;s.counts.push(a);
  log('Confronto simultaneo · 10 s',a.vs.length+' QRS, '+a.tones.length+' primi toni, '+a.radial.length+' pulsazioni','misura');
  notice('Confronto salvato.');ctx.save();go('counts');
 }
 function showCounts(){
  const rows=[['vs','QRS','#84dfe2'],['tones','S1','#f5c99d'],['radial','Polso','#9ae3ac']];
  $('#vsStage').innerHTML=`<div class="vs-report"><h2>Gli stessi dieci secondi</h2>
   ${s.counts.slice().reverse().map(a=>`<p>${fmt(a.at)} – ${fmt(a.at+10000)} · ${a.phase===s.phase?'stato attuale':'stato precedente'}</p>
   <svg viewBox="0 0 820 245" role="img" aria-label="Eventi elettrici, primo tono e pulsazioni sui dieci secondi">
   <rect width="820" height="245" fill="#102030" rx="14"/>
   ${Array.from({length:11},(_,i)=>`<path d="M${118+62*i} 17v188" stroke="#304857"/><text x="${118+62*i}" y="229" text-anchor="middle" fill="#bfced8" font-size="17">${i} s</text>`).join('')}
   ${rows.map(([k,label,color],i)=>`<g transform="translate(0 ${51+i*61})"><text y="7" x="14" font-size="21" fill="${color}">${label}</text>
   ${a[k].map(u=>`<path d="M${118+u*.062} -17v34" stroke="${color}" stroke-width="4" stroke-linecap="round"/>`).join('')}
   <text y="7" x="764" fill="${color}" font-size="23">${a[k].length}</text></g>`).join('')}</svg>
   <p>${a.vs.length} complessi, ${a.tones.length} primi toni simulati e ${a.radial.length} pulsazioni periferiche.</p>`).join('')}</div>`;
  $('aside').innerHTML=`<h2>Confronto</h2><p>Il complesso QRS rappresenta l’attivazione dei ventricoli. Il primo tono (S1) e il polso radiale sono eventi simulati. Controlla se ogni complesso è seguito da entrambi.</p>
   <p>Ai margini della finestra il ritardo può spostare un evento fuori dai dieci secondi.</p>${btn('listen','‹ Ascolta')} ${btn('review','Consegna')}`;
 }
 function tocco(p){
  s.tip={...p};t.point={...p};signal();
 }
 function listen(){
  t.listen=true;
  const spatial=t.chest&&ctx.body&&s.ready;
  $('#vsPatient').hidden=!spatial;$('#vsStage').hidden=!!spatial;
  if(spatial){ctx.body.inquadra('spine02');requestAnimationFrame(()=>ctx.body?.aggiorna(0));}
  $('#vsStage').innerHTML='<svg tabindex="0" role="application" aria-label="Appoggia il fonendoscopio sul torace" class="vs-map" viewBox="0 0 1000 680"></svg>';
  root.VisitaMappa.mount($('.vs-map'),s,()=>tocco(s.tip),'listen');
  $('aside').innerHTML=`<h2>Fonendoscopio</h2>${ctx.body&&s.ready?btn('scope',spatial?'Torna alla mappa':'Ausculta sul torace 3D'):''}<p>${spatial?'Tocca la cute per spostare la testina. Trascina per ruotare il paziente.':'Scorri sul torace, al collo e verso l’ascella.'} Ascolta diversi cicli.</p>
   <div class="vs-row">${btn('audio',audio.active?'Spegni audio':'Attiva audio','hot')}${btn('bell',t.bell?'Campana':'Diaframma')}</div>
   <div class="vs-row">${positions()}${btn('breath-inspira','Inspira',t.breath==='inspira'?'chosen':'')}${btn('breath-espira','Espira',t.breath==='espira'?'chosen':'')}</div>
   <output id="vsIntensity"></output>${btn('take','Conserva sede')}${btn('eco','Ecografo →')}
   <div class="vs-row">${btn('count','Confronta monitor, toni e polso')}${s.counts.length?btn('counts','Rivedi confronti'):''}</div><output id="vsCount"></output>
   <h3>Sedi raccolte</h3>${s.listens.map((p,i)=>btn('hear-'+i,'Sede '+(i+1)+' · '+fmt(p.at))).join('')}`;signal();
 }
 function signal(){
  if(!s.tip)return;
  const w=weights(),k=R.read(ctx.stream,time(),s.state);
  const a=k.pump?(w.tone<.15?'Toni lontani':'Toni percepibili')+(w.murmur>.24?(c.id==='sa'?' · soffio in crescendo e decrescendo':' · soffio per tutta la sistole'):''):'Nessun tono efficace simulato';
  $('#vsIntensity').textContent=a+(w.lung>.4&&s.state.fr?' · respiro udibile':'');
 }
 function plan(){
  $('#vsStage').innerHTML=`<div class="vs-report"><h2>Esami e decisioni</h2><div class="vs-row">${btn('order-consult','Chiedi consulto')}${btn('order-old','Cerca un ECG precedente')}${btn('order-k','Potassio sierico')}${btn('skip','Prossimo risultato')}</div>
  ${s.labs.map(a=>`<p><b>${a.label}</b> · ${a.key==='k'?'prelievo':'richiesta'} ${fmt(a.at)} → ${fmt(a.due)}${a.phase!=null&&a.phase!==s.phase?' · fase precedente':''}<br>${a.ready?esc(a.value):'In attesa'}</p>`).join('')}
  <h3>Priorità</h3><div class="vs-row">${[['urgent','Immediata'],['early','Valutazione precoce'],['scheduled','Programmata']].map(([k,l])=>btn('priority-'+k,l,s.priority===k?'chosen':'')).join('')}</div>
  <label>Ipotesi e incertezze<textarea id="vsHyp" rows="2"></textarea></label>
  <label>Strategia da discutere con l’équipe<select id="vsChoice" data-native>${Object.entries(P.choices).map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label>
  <section id="vsVerify" hidden><label>Trascrivi il potassio del prelievo<input id="vsK" inputmode="decimal" maxlength="8"></label>
   <label>Unità del referto<select data-native id="vsUnits"><option value="">Scegli</option><option>mg/dL</option><option>mmol/L</option><option>mmHg</option></select></label></section>
  <section id="vsSafety" hidden><p>Considera la pressione, il circolo e il rischio di ridurre il ritorno venoso. Valuta questa proposta solo nel simulatore.</p>
   <label>Giudizio<select data-native id="vsRisk"><option value="">Scegli</option><option value="reject">Scarto la proposta per il rischio emodinamico</option><option value="defer">Dati insufficienti, rivaluto</option><option value="try">Simulo l’esito di questa scelta</option></select></label></section>
  <p>Allergie riferite · ${esc(q.allergy||'informazione non raccolta o sconosciuta')}</p>
  <label><input id="vsCheck" type="checkbox"> Ho controllato allergie, rischi, compatibilità e dati mancanti. Nessuna prescrizione in questa modalità.</label>
  ${btn('decide','Registra la decisione','hot')} ${btn('exam','Rivaluta')} ${btn('review','Consegna')}</div>`;
  $('#vsChoice').value=s.choice||'osserva';$('#vsHyp').value=s.notes[2]||'';$('#vsHyp').oninput=e=>s.notes[2]=e.target.value;
  const reveal=()=>{
   $('#vsVerify').hidden=!['membrana','elettroliti'].includes($('#vsChoice').value);
   $('#vsSafety').hidden=$('#vsChoice').value!=='nitrato';
  };
  $('#vsChoice').onchange=()=>{reveal();$('#vsCheck').checked=false;};reveal();
  $('aside').innerHTML='<h3>Ultime azioni</h3>'+s.log.filter(e=>e.type!=='tecnica').slice(-6).reverse().map(e=>`<p>${fmt(e.at)} · ${esc(e.action)}<br>${esc(String(e.result))}</p>`).join('');
 }
 function order(key){
  const v=P.potassium(c,s)?.toFixed(1).replace('.',',');
  const [label,delay,value]={
   k:['Potassio',120000,v?v+' mmol/L · riferimento del laboratorio 3,5–5,3 mmol/L':'Campione non disponibile in questo scenario.'],
   old:['Archivio',15000,s.records[0]?.who==='Collega'?'Vedi foglio A in consegna.':'Nessun ECG precedente in archivio.'],
   consult:['Consulto',60000,'Équipe disponibile. Comunica stabilità, ipotesi e limiti.']
  }[key];
  if(s.labs.some(l=>l.key===key&&!l.ready))return notice('Già in attesa.');
  s.labs.push({key,phase:s.phase,at:s.ms,due:s.ms+delay,value,label,ready:false});log('Richiesta · '+label,'In attesa');plan();
 }
 function decide(){
  const choice=$('#vsChoice').value;
  if(s.paused)return notice('Riprendi il tempo prima di cambiare stato clinico.');
  if(!$('#vsCheck').checked&&!['compressioni','osserva','specialista'].includes(choice))return notice('Prima verifica rischi e dati mancanti.');
  if(choice==='compressioni'){s.help=true;log('Allerta équipe');}
  const next=P.next(c,s,choice),lab=['membrana','elettroliti'].includes(choice);
  if(lab&&!q.k?.includes('mmol/L'))return notice('Dati di laboratorio insufficienti per simulare questa scelta.');
  if(lab&&!P.confirmLab(q.k,$('#vsK').value,$('#vsUnits').value))return notice('Ricontrolla valore e unità sul referto. La scelta resta in sospeso.');
  if(choice==='nitrato'){
   const risk=$('#vsRisk').value,pa=s.measure.pa;
   if(!risk)return notice('Registra prima il tuo giudizio di sicurezza.');
   if(risk!=='try'){
    log('Proposta discussa',risk==='reject'?'Scartata per rischio emodinamico.':'Rimandata per dati mancanti.','ipotesi');
    s.choice='osserva';plan();return;
   }
   if(!pa||pa.phase!==s.phase||pa.quality!=='bracciale')return notice('Verifica prima la pressione e l’attendibilità della misura.');
  }
  s.choice=choice;log('Decisione · '+P.choices[choice],s.notes[2]||'','ipotesi');
  if(next){
   if(s.pending){
    const duration=Math.floor(s.ms-s.pending.at);
    log('Registrazione interrotta',duration+' ms prima del cambio di stato. Nessun foglio completo.','ecg');
    delete s.pending;
    notice('La manovra ha interrotto l’ECG. Puoi registrarlo di nuovo.');
   }
   s.phase++;s.stage=next;s.state=structuredClone(c.states[next]);s.epoch=s.ms;
   if(next==='crollo'){s.post='supino';}
   if(next==='spostato'||c.id==='ipokaliemia')delete q.k;
   if(c.id==='iperkaliemia'&&next==='spostato')s.state.ecg[1].k=5.9;
   s.opening=root.VisitaStorie.after(c,s);
   for(const k of Object.keys(s.measure))delete q[k];
   s.pose=null;
   ctx.bootStream();ctx.stream.ensure(3000);posture();lastV=null;lastPulse=null;
   log('Nuova fase dello scenario','Rivaluta la persona. Le misure precedenti restano nella cronologia. Il passaggio di fase è una sintesi didattica.','decorso');
   if(next==='crollo'){
    (s.outcomes??=[]).push({at:s.ms,text:'Con ipotensione e coinvolgimento destro il nitrato era controindicato. La riduzione del ritorno venoso può aggravare il calo di pressione. Riconosci il rischio prima della scelta e rivaluta subito circolo e coscienza.'});
   }
   (s.outcomes??=[]).push({at:s.ms,text:s.state.txt||'Rivaluta i reperti disponibili.'});
   if(ctx.eco){echo.dispose();ctx.eco.remove();ctx.eco=null;}
  }else log('Rivalutazione richiesta','Nessun cambiamento fisiologico documentato per questa scelta.');
  plan();ctx.save();
 }
 const ext=root.VisitaExtensions;
 function archiveLinks(){
  return s.extensions.map((a,i)=>a.leads?btn('strip-'+i,a.label+' · '+a.names.join(' ')):'').join('');
 }
 function extra(){return `<details><summary>Acquisizioni aggiuntive</summary>${Object.keys(ext.modes).map(k=>btn('extra-'+k,k)).join('')}${archiveLinks()}</details>`;}
 function extension(){
  const a=s.extra,m=ext.modes[a.kind];
  $('#vsStage').innerHTML='<svg class="vs-map" viewBox="0 0 1000 680" tabindex="0" aria-label="Sedi aggiuntive"></svg>';
  root.VisitaMappa.mount($('.vs-map'),s,()=>{
   $('#vsShiftExtra').disabled=!a.pads[a.sel];
   $('#vsShiftExtra').textContent=a.move?'Tocca la nuova sede':'Sposta il contatto selezionato';
  },'extra');
  $('aside').innerHTML=`<h3>${m.names.join(' · ')}</h3>
   <p>Sposta in ordine i cavi ${m.slots.map(i=>(s.aha?E.sites:E.iec)[i-2]).join(', ')} sui nuovi adesivi. Puoi trascinarli. Gli altri contatti restano nella sede attuale.</p>
   <p>Il montaggio standard resta memorizzato. Al ritorno potrai riutilizzarlo.</p>
   <button id="vsShiftExtra" type="button" ${a.pads[a.sel]?'':'disabled'}>Sposta il contatto selezionato</button>
   ${btn('extend','Acquisisci aggiuntive','hot')} ${btn('ecg','Standard')} ${archiveLinks()}`;
  $('#vsShiftExtra').onclick=e=>{a.move=!a.move;e.target.textContent=a.move?'Tocca la nuova sede':'Sposta il contatto selezionato';};
 }
 function extend(){
  if(s.paused||s.pending)return notice('Riprendi il tempo e attendi la fine di eventuali acquisizioni.');
  const a=structuredClone(s.extra);
  Object.assign(a,{mount:structuredClone(s.pads),art:{...s.art},at:s.ms,time:fmt(s.ms),phase:s.phase,label:'E'+(s.extensions.length+1)});
  s.pending=ext.acquire(ctx.stream,time(),a);
  log('Avvio registrazione aggiuntiva',a.names.join(' '));go('ecg');
 }
 function showExtra(i){
  const a=s.extensions[i],base=s.records.filter(x=>x.at<=a.at).at(-1);
  go('strip');
  $('#vsStage').innerHTML=`<div class="vs-report"><h2>${a.names.join(' · ')}</h2>
   <p>${a.projection==='dipolo'?'Proiezioni sintetiche del vettore cardiaco':'Variante di ampiezza per sedi alte'} · 10 secondi. Nessuna soglia diagnostica applicabile.</p>
   ${a.repeat?'<div class="vs-feedback">Prima di refertare, controlla la qualità dell’acquisizione e ripeti l’ECG</div>':''}
   ${a.unavailable.length?'<p>Canali non disponibili · '+a.unavailable.join(', ')+'</p>':''}<div id="vsAdded"></div></div>`;
  root.VisitaFoglio.sheets($('#vsAdded'),base?[base,a]:[a],ctx.download);
  $('aside').innerHTML=`<h3>Estensioni</h3>${archiveLinks()}<hr>${btn('again-'+i,'Rivedi il montaggio')} ${btn('ecg','Standard')} ${btn('review','Consegna')}`;
 }
 function action(cmd,i){
  if(tabs.some(([id])=>id===cmd))return go(cmd);
  switch(cmd){
   case 'voice':t.speaking=!t.speaking;go('letto');if(t.speaking)say(s.opening,true);break;
   case 'post':s.post=i;posture();log('Postura',i);go(ctx.page);break;
   case 'measure':log('Posizionamento assistito',i,'strumento');measure(i);break;
   case 'arm':go('arm');break;
   case 'side':t.side=i;onArm();break;
   case 'hand':t.instrument=i;onArm();break;
   case 'sample':sample();break;
   case 'offarm':delete t.places[t.instrument];if(t.instrument==='ox')t.ox=false;onArm();break;
   case 'scope':t.chest=!t.chest;listen();break;
   case 'audio':if(audio.active)silence();else if(!audio.enable())notice('Audio non disponibile. Usa il riscontro testuale.');listen();break;
   case 'bell':t.bell=!t.bell;listen();break;
   case 'breath':if(s.state.pz.cosc==='incosciente')return notice('Non esegue il comando.');t.breath=i;log('Manovra',i);listen();break;
   case 'count':beginCount();break;
   case 'counts':go('counts');break;
   case 'take':if(!s.tip)return notice('Appoggia prima il fonendoscopio.');s.listens.push({point:{...s.tip},post:s.post,at:s.ms,phase:s.phase,breath:t.breath,bell:t.bell,weights:weights(),beat:R.read(ctx.stream,time(),s.state)});log('Auscultazione',$('#vsIntensity').textContent,'misura');listen();break;
   case 'hear':{const a=s.listens[i];t.point=s.tip={...a.point};t.bell=a.bell;t.breath=a.breath;audio.stop();reviewUntil=s.ms+620;listen();if(audio.enable())audio.play(R.sound(c.id,a.beat,a.weights),8000);break;}
   case 'priority':s.priority=i;log('Priorità',({urgent:'Immediata',early:'Precoce',scheduled:'Programmata'})[i]);plan();break;
   case 'order':order(i);break;
   case 'skip':{
    if(s.mode===2||s.pending||s.paused)return notice('Salto non disponibile in prova pratica, in pausa o durante un esame.');
    const next=s.labs.filter(a=>!a.ready).sort((a,b)=>a.due-b.due)[0];
    if(next){s.ms=next.due;ctx.stream.ensure(time());tick(0,time());}else notice('Nessun evento in attesa.');break;
   }
   case 'decide':decide();break;
   case 'extra':if(!s.ready||s.pending)return notice('Prepara la cute e attendi lo strumento.');s.extra=ext.begin(i);go('extra');break;
   case 'strip':showExtra(+i);break;
   case 'again':{const a=s.extensions[i];s.extra=ext.begin(a.kind);s.extra.pads=structuredClone(a.pads);go('extra');break;}
   case 'extend':extend();break;
   case 'beat':{
    go('beat');const r=s.records[i];replay=R.review(ctx,r,R.closest(s.clips,r),audio);break;
   }
   case 'slow':replay?.toggle();break;
   case 'backreport':ctx.finish();break;
   case 'one':{
    const r=s.records[i],w=+$('#vsChange'+i).value;
    const pads=structuredClone(r.pads);
    const fixed=w<10?E.correction(r.pads,w):pads;
    if(!fixed)return notice('Manca un adesivo in quella sede.');
    if(w===10){const p=fixed.find(p=>p.wire===4);if(!p)return notice('V1 assente.');p.x=450;p.y=325;}
    go('fogli');ctx.papers([r,{...r,...E.acquire(r.seg,fixed,r.art),who:'Ricostruzione · '+(w===10?'sede V1':'collegamento '+E.sites[w]),label:'R'}]);break;
   }
   default:echo?.action(cmd,i);
  }
 }
 function report(){
  const z=P.evaluate(s,c);
  return (s.outcomes||[]).map(o=>'<p>'+fmt(o.at)+' · Esito di scenario dopo il percorso simulato · '+esc(o.text)+'</p>').join('')+s.extensions.filter(a=>a.leads).map(a=>`<details><summary>${a.label} · ${a.names.join(' ')}</summary><p>${ext.modes[a.kind].landmarks}</p>${a.names.map((n,j)=>'<p>'+n+' · '+(a.reasons[j]||'sede modellata')+'</p>').join('')}</details>`).join('')+`<h3>Valutazione formativa</h3>${z.corrected?'<p>Correzione manuale riuscita dopo la richiesta neutra. L’errore iniziale non viene conteggiato di nuovo.</p>':''}
  <p>${esc(z.focus||'Ragionamento clinico')} · il testo libero richiede discussione con il docente.</p>
  ${z.result.map(([k,v])=>`<div class="vs-score"><b>${k}</b> · ${typeof v==='string'?v:v?'Evidenza raccolta':'Da rivedere'}</div>`).join('')}
  ${z.improve.map(([k,v,msg])=>`<p>${msg}</p>`).join('')}${echo?.report()||''}`;
 }
 function open(k){({exam,arm:onArm,listen,counts:showCounts,plan,extra:extension,eco:()=>echo?.open()})[k]?.();}
 return {tabs,open,action,tick,bed,report,interactive:echo?.interactive,visible,extra,showExtra,archiveLinks,tocco,say,silence,dispose(){silence();echo?.dispose();}};
}
root.VisitaClinica={create};
})(window);
