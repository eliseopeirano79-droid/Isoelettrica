/* Ciclo di vita isolato dai casi guidati. L'archivio conserva anche i campioni,
   mai nella cache di rete, mai nelle chiavi dei progressi 46/47. */
(function(root){
'use strict';
const F=root.VisitaFormazione,E=root.VisitaECG,H=root.VisitaStorie,A=root.ISO_APP,esc=A.esc;
const catalog=H.build(root.ISO_CASI_DATI,root.ISO_AMBULATORIO);
root.VisitaPercorsi.extraCases(catalog);
const $=q=>document.querySelector('#vs '+q), fmt=ms=>new Date(ms).toISOString().slice(11,19);
const btn=(a,t,cls='')=>`<button type="button" class="${cls}" data-do="${a}">${t}</button>`;
const feedback='Prima di refertare, controlla la qualità dell’acquisizione e ripeti l’ECG';
let host,c,s,stream,body,map,active=false,page='letto',tickId,prev=0,request=0,dbp,aux,eco,audio,mode=0;
function db(){
 if(!dbp)dbp=new Promise((yes,no)=>{
  const o=indexedDB.open('iso-visite-48',1);
  o.onupgradeneeded=()=>o.result.createObjectStore('sessioni');o.onsuccess=()=>yes(o.result);o.onerror=()=>no(o.error);
 });
 return dbp;
}
async function archive(key,value){
 const conn=await db();
 return new Promise((ok,fail)=>{
  const txn=conn.transaction('sessioni',value===undefined?'readonly':'readwrite'),st=txn.objectStore('sessioni');
  const op=value===undefined?st.get(key):value===null?st.delete(key):st.put(value,key);
  txn.oncomplete=()=>ok(op.result);txn.onabort=()=>fail(txn.error);
 });
}
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function log(action,result='',type='azione'){
 s.log.push({at:s.ms,action,result,type,phase:s.phase});
}
function notice(text){const n=$('.vs-notice');if(n)n.textContent=text;}
function save(explicit=false){
 const v=s;if(!v)return;F.note(v);
 return archive(v.key,v).then(()=>{if(explicit&&v===s)notice('Visita salvata sul dispositivo, inclusi i fogli.');}).catch(()=>{if(v===s)notice('Salvataggio locale non disponibile. Esporta la visita in JSON.');});
}
function launch(home){
 host=document.createElement('section');host.id='vs';host.className='vs';host.setAttribute('aria-label','Visita interattiva');
 home.hidden=true;home.after(host);host.onclick=click;list();
}
function list(){
 const token=++request;
 if(s)save();dispose();s=null;page='elenco';
 host.innerHTML=`<div class="vs-index"><div class="vs-row">${btn('home','‹ Casi clinici')}<span class="vs-tag">SIMULAZIONE · ADULTI</span></div>
 <h2>Visita interattiva</h2><p>Incontra la persona, raccogli la storia e scegli gli strumenti. I fogli restano disponibili per il confronto.</p>
 <div class="vs-row"><label>Percorso <select data-native id="vsMode"><option>Apprendimento</option><option>Autonomo</option><option>Prova pratica OSCE</option></select></label>
 <label>Variante <select data-native id="vsVariant"><option>Prima visita</option><option>ECG dal collega</option><option>Secondo profilo</option></select></label></div>
 <label><input id="vsLite" type="checkbox"> Scena leggera senza ombre</label>${F.ui(catalog,btn,esc,fmt)}<div class="vs-cards">${catalog.map((p,i)=>`<article ${i>=8?'class="vs-other"':''}><span>${String(i+1).padStart(2,'0')}　/　${p.person.sesso==='F'?'Donna':'Uomo'}, ${p.person.eta} anni</span>
 <h3>${esc(p.title)}</h3><div class="vs-row">${btn('start-'+i,'Entra →',i===0?'hot':'')}<span id="vsResume${i}"></span></div></article>`).join('')}</div>
 <p class="vs-notice" role="status">Casi sintetici per esercitazione. Le stazioni oltre le prime otto hanno approfondimento variabile. Nessuna validazione clinica indipendente.</p>
 ${btn('clear','Gestisci i salvataggi')}</div>`;
 $('#vsMode').selectedIndex=mode;
 try{$('#vsLite').checked=localStorage.getItem('vs-light')==='1';}catch{}
 const update=async()=>{
  const variant=$('#vsVariant').selectedIndex;mode=$('#vsMode').selectedIndex;
  try{
   const conn=await db(),op=conn.transaction('sessioni').objectStore('sessioni').getAllKeys();
   op.onsuccess=()=>{if(token!==request||!$('#vsVariant'))return;
    catalog.forEach((v,i)=>$('#vsResume'+i).innerHTML=op.result.includes(key(v,variant,mode))?btn('resume-'+i,'Riprendi'):'');
   };
  }catch{notice('Archivio locale non disponibile. Puoi esportare la visita.');}
 };
 $('#vsVariant').onchange=$('#vsMode').onchange=update;update();
}
const key=(p,v,m)=>[p.id,v,m].join('/');
async function start(i,resume,options={}){
 const v=options.v??$('#vsVariant').selectedIndex,m=options.m??$('#vsMode').selectedIndex;
 const k=(options.group?options.group+'/':'')+key(catalog[i],v,m);
 const token=++request;
 let saved;
 try{saved=await archive(k);}catch{}
 if(token!==request||!host)return;
 if(!resume&&saved&&!confirm('Iniziare da capo e sostituire questa visita salvata?')){list();return;}
 const light=$('#vsLite').checked;c=catalog[i];mode=m;
 s=(resume&&saved)||{key:k,shift:options.shift,goal:options.goal,index:i,variant:v,mode:m,seed:481+i*19+v,phase:0,ms:0,epoch:0,state:structuredClone(c.initial),pads:[],art:{},log:[],records:[],clips:[],labs:[],known:{},notes:{},tools:{},sel:-1,wire:null,paused:false};
 if(s.phase){
  s.opening=H.after(c,s);
  for(const l of s.log)if(l.type==='decorso'&&l.action==='Dopo l’intervento dell’équipe'){
   (s.outcomes??=[]).push({at:l.at,text:l.result});l.action='Nuova fase dello scenario';l.result='Rivaluta la persona.';
  }
 }else s.opening??=s.state.pz?.cosc==='incosciente'?'La persona non risponde.':c.opening;
 aux=root.VisitaClinica?.create(ctx);
 if(!saved||!resume){
  log('Ingresso',s.opening);
  if(v===2 && c.id==='inversione-elettrodi')s.state.ecg[1].hr=68;
  if(v===2&&c.id==='ripolarizzazione-precoce')s.art.tremore=true;
  if(v===1){
   bootStream();
   s.pads=E.clean();E.connect(s.pads,0,1);s.consent=true;s.ready=true;
   s.records.push(record('Collega'));s.ms+=10000;log('Consegna','ECG A del collega','ereditato');
  }
 }
 bootStream();
 host.innerHTML=`<header><div class="vs-row">${btn('list','‹ Visite')}<strong>${esc(c.name)} · ${c.person.eta} anni</strong><span id="vsTime"></span>${btn('pause','Pausa')}${btn('help','Chiama aiuto','help')}${btn('save','Salva')}${btn('json','JSON')}</div></header>
 <nav class="vs-row" aria-label="Strumenti della visita"></nav><div class="vs-notice" role="status"></div>
 <div class="vs-main"><div class="vs-area"><div id="vsPatient" class="casi-stage"></div><div id="vsStage" hidden></div></div><aside></aside></div>`;
 const p=$('#vsPatient');
 s.skin='#'+root.VisitaCorpo.palettes[(s.index+s.variant*5)%8][0].toString(16);
 try{localStorage.setItem('vs-light',light?'1':'0');}catch{}
 body=root.ISO_PAZIENTE?.crea(p,{visita:true,room:[0,6,7,8,9].includes(i)?'visita':s.state.pz.polso===false||[1,2,5].includes(i)?'urgenza':'reparto',stato:()=>s,leggera:!!light,tocco:()=>page==='ecg'&&s.spatial&&!!map||page==='listen'&&s.tools.chest,applica:p=>page==='listen'?aux.tocco(p):map?.place(p)});
 function fallback(){
  if(!s||!p.isConnected)return;
  body?.distruggi();body=null;s.spatial=false;if(page==='ecg')go('ecg');
  if(page==='listen'){s.tools.chest=false;go('listen');}
  p.innerHTML=`<svg viewBox="0 0 1000 680" aria-label="Paziente, schema in due dimensioni">${root.VisitaMappa.anatomy(s).replaceAll(/vs(Skin|Body|Glow|Cloth)/g,'vsBed$1')}</svg>`;
 }
 if(body){body.suErrore=fallback;posture();}else fallback();
 go(s.pending?'ecg':v===1&&!resume?'fogli':'letto');
 prev=0;tickId=requestAnimationFrame(tick);
}
function bootStream(){
 stream=E.source(A,s.state.ecg,s.seed+s.phase);
 for(let t=0;t<=s.ms-s.epoch+60000;t+=60000)stream.ensure(t+3000);
}
function posture(){
 body?.imposta({...s.state.pz,fr:s.state.fr,post:s.post||s.state.pz.post,visita:true,monitor:s.tools.monitor,profilo:s.index+s.variant*5},c.person);
}
function record(who){
 const t=s.ms,seg=E.freeze(stream,3000+t-s.epoch),pads=structuredClone(s.pads),art={...s.art};
 const reading=E.acquire(seg,pads,art);
 return {...reading,who,pads,art,seg,at:t,time:fmt(t),phase:s.phase,state:structuredClone(s.state),label:String.fromCharCode(65+s.records.length),aha:!!s.aha,tools:structuredClone(s.tools),post:s.post};
}
function tick(t){
 if(!s)return;
 tickId=requestAnimationFrame(tick);
 const live=active&&!document.hidden&&!s.paused;
 const dt=live&&prev?Math.min(1000,t-prev):0;prev=live?t:0;
 if(dt){
  s.ms+=dt;
  const time=3000+s.ms-s.epoch;
  stream.ensure(time);
  aux?.tick(dt,time);
  if(s.pending){
   const rem=s.pending.at+10000-s.ms;
   if(rem<=0){
    const r=s.pending;
    if(r.kind)s.extensions.push(r);else s.records.push(r);
    delete s.pending;
    log('ECG '+r.label,'Acquisizione conclusa','ecg');
    if(page==='ecg'){if(r.kind)aux.showExtra(s.extensions.length-1);else go('fogli');}
    else{tools();notice('Foglio '+r.label+' disponibile. Puoi terminare la manovra in corso e aprire Fogli.');}
    save();
   }else if($('#vsWait'))$('#vsWait').textContent='Acquisizione in corso · '+Math.ceil(rem/1000)+' s';
  }
  if(!$('#vsPatient').hidden)body?.aggiorna(dt);
 }
 if($('#vsTime'))$('#vsTime').textContent=fmt(s.ms);
}
function dispose(){
 root.VisitaTutor.cancel();cancelAnimationFrame(tickId);aux?.dispose();aux=null;body?.distruggi();body=null;
 if(eco)eco.remove();eco=null;map=null;stream=null;
}
function visibility(on){
 active=on;prev=0;
 if(!s)return;
 if(!on){save();aux?.silence();}
 aux?.visible(on&&!s.paused&&!document.hidden,page);
}
function tools(){
 const nav=[['letto','Paziente'],['ecg','ECG'],['fogli','Fogli · '+(s.records.length+s.extensions.length)],...(aux?.tabs||[]),['review','Consegna']];
 $('nav').innerHTML=nav.map(([a,t])=>btn(a,t,page===a?'chosen':'')).join('')+btn('panel','Pannello');
 $('[data-do=pause]').textContent=s.paused?'Riprendi':'Pausa';
}
function go(next){
 if(!s)return;
 if(next==='listen'||next==='eco'||next==='probe')s.tools.last=next;
 if(next==='fogli'&&!s.records.length){if(s.extensions.at(-1)?.leads)return aux.showExtra(s.extensions.length-1);notice('Nessun foglio acquisito.');return;}
 root.VisitaTutor.cancel();page=next;map=null;tools();notice('');host.classList.remove('collapse');
 const bed=next==='letto',stage=$('#vsStage');
 $('#vsPatient').hidden=!bed;stage.hidden=bed;stage.replaceChildren();
 $('aside').innerHTML='';host.dataset.page=page;
 aux?.visible(active&&!s.paused,page);
 if(bed){
  requestAnimationFrame(()=>{body?.misura();body?.aggiorna(0);});talk();
 }else if(page==='ecg')ecg();
 else if(page==='fogli')papers();
 else if(page==='review')review();
 else aux?.open(next);
 $('aside').scrollTop=0;stage.scrollTop=0;
 if(s.pending&&page!=='ecg')notice('Acquisizione in corso. Puoi continuare l’esame.');
}
function talk(){
 const answers=s.log.filter(e=>e.type==='storia').slice(-2);
 $('aside').innerHTML=`<div class="vs-tag">${esc(c.title)}</div><h2>${esc(c.name)}</h2><blockquote id="vsGreeting">${esc(s.opening)}</blockquote>${s.goal?'<p>Stazione breve · '+(s.goal==='v1'?'Acquisisci un ECG con attenzione ai reperi parasternali.':'Acquisisci un taglio apicale per la volumetria.')+' Poi apri la consegna.</p>':''}
 ${answers.map((e,i)=>`<p><b>${esc(e.action)}</b><br><span ${i===answers.length-1?'id="vsSpeech"':''}>${esc(e.result)}</span></p>`).join('')}
 ${body?'<div class="vs-row">'+btn('cam-letto','Letto')+btn('cam-head','Volto')+btn('cam-spine02','Torace')+btn('cam-wrist.L','Arti')+(s.tools.monitor?btn('cam-monitor','Monitor'):'')+'</div>':''}
 <form id="vsAsk"><input aria-label="Domanda al paziente" placeholder="Da quando? Farmaci?" maxlength="160">${btn('ask','Chiedi')}</form>
 <div class="vs-row">${H.topics.slice(0,3).map(([q],i)=>btn('q-'+i,q)).join('')}</div>
 <details><summary>Farmaci, precedenti e testimoni</summary><div class="vs-row">${H.topics.slice(3).map(([q],i)=>btn('q-'+(i+3),q)).join('')}</div></details>
 <hr><h3>Preparazione</h3><div class="vs-row">${btn('consent',s.consent?'Manovra spiegata':'Spiega e chiedi consenso')}${btn('ready',s.ready?'Ricopri il torace':'Sposta il camice e prepara la cute')}${btn('ecg','Elettrocardiografo →','hot')}</div>
 ${s.mode===0?'<p>Usa i reperi toracici e i lati della persona. Una volta registrato, puoi misurare ogni foglio.</p>':''}${aux?.bed()||''}${s.mode===0&&s.state.pz.cosc!=='incosciente'?root.VisitaTutor.ui(false):''}`;
 $('#vsAsk').onsubmit=e=>{e.preventDefault();ask($('#vsAsk input').value);};
}
function ask(q){
 const [action,result,key]=H.answer(c,s,q);
 const patient=key&&key!=='witness';
 if(key)s.known[key]=result;
 if(patient){
  s.lastReply={phase:s.phase,reply:[action,result,key]};
  s.parlaFino=s.ms+Math.min(7600,55*result.length);
 }
 log(action,result,'storia');talk();aux?.say(patient?result:'');
}
function ecg(){
 const stage=$('#vsStage');
 stage.innerHTML='<svg class="vs-map" tabindex="0" role="application" aria-label="Superficie del paziente. Frecce per esplorare, Invio per applicare" viewBox="0 0 1000 680"></svg>';
 if(!s.ready){stage.innerHTML='<div class="vs-center"><h2>Preparazione</h2><p>Lascia coperta la persona. Spiega la registrazione e prepara la cute prima di applicare gli adesivi.</p>'+btn('letto','Torna al paziente','hot')+'</div>'; }
 else if(!s.pending)map=root.VisitaMappa.mount($('.vs-map'),s,(what,moving)=>{
  if(moving)return;log('Montaggio',s.pads.map(p=>[p.x,p.y,p.wire,p.contact]),'tecnica');controls();
 });
 else {root.VisitaMappa.mount($('.vs-map'),s,()=>{});$('.vs-map').inert=true;}
 if(map){
  zoom();
  if(body&&s.spatial){
   stage.hidden=true;$('#vsPatient').hidden=false;
   requestAnimationFrame(()=>{body?.inquadra('spine02');body?.aggiorna(0);});
  }
 }
 controls();
}
function zoom(){
 const el=$('.vs-map');
 const rect=[null,'270 120 522 365','0 0 202 666','798 0 202 666'][s.zoom||0];
 el.setAttribute('viewBox',rect||'0 0 1000 680');
}
function controls(){
 const pad=s.pads[s.sel],labels=s.aha?E.sites:E.iec;
 if(s.pending){$('aside').innerHTML='<h2 id="vsWait">Acquisizione in corso</h2><p>10 secondi · 12 derivazioni simultanee</p>'+btn('letto','Al letto');return;}
 const old=$('aside').scrollTop;
 $('aside').innerHTML=`<div class="vs-row"><b>ECG a riposo</b>${btn('standard',s.aha?'AHA':'IEC')}${body&&map?btn('spatial',s.spatial?'Mappa e arti':'Sul torace 3D'):''}</div>${body&&s.spatial&&map?'<p>Un tocco applica o seleziona. Trascina per ruotare. Per gli arti torna alla mappa.</p>':''}
 <p>${s.wire==null?'Tocca la cute per applicare un adesivo. Trascinalo per spostarlo.':'Tocca un adesivo per collegare '+labels[s.wire]+'. Se occupato, i due cavi si scambiano.'}</p>
 <div class="vs-row">${btn('wire-clear','Adesivi · '+s.pads.length+'/10',s.wire==null?'chosen':'')}${btn('ribs',s.ribs?'Nascondi reperi':'Palpa i reperi')}${btn('zoom',['Ingrandisci torace','Arti destri','Arti sinistri','Tutta la mappa'][s.zoom||0])}</div>
 <div class="vs-wires">${labels.map((n,i)=>`<button data-wire="${i}" aria-pressed="${s.wire===i}" class="${s.wire===i?'chosen':''}"><i style="background:${E.colors[+!!s.aha][i]}"></i>${n}<small>${s.pads.some(p=>p.wire===i)?'●':'○'}</small></button>`).join('')}</div>
 <div class="vs-row">${btn('record','Registra ECG','hot')}${btn('letto','Al letto')}</div>
 ${pad?`<hr><b>Adesivo ${s.sel+1} · ${labels[pad.wire]||'libero'}</b>
 <div class="vs-row">${btn('move',s.move?'Tocca la nuova sede':'Sposta')}${btn('unplug','Scollega')}${btn('remove','Rimuovi')}</div>
 <label>Contatto <select data-native id="vsContact"><option value="ok">Aderente</option><option value="debole">Instabile</option><option value="off">Staccato</option></select></label>`:''}
 <details><summary>Condizioni di registrazione</summary>${['tremore','deriva','rete','movimento'].map(k=>`<label><input type="checkbox" data-art="${k}" ${s.art[k]?'checked':''}> ${k}</label>`).join(' ')}</details>${aux?.extra()||''}`;
 if(pad){$('#vsContact').value=pad.contact;$('#vsContact').onchange=e=>{pad.contact=e.target.value;log('Contatto '+(s.sel+1),pad.contact);};}
 $('aside').querySelectorAll('[data-art]').forEach(x=>x.onchange=()=>{s.art[x.dataset.art]=x.checked;});
 $('aside').querySelectorAll('[data-wire]').forEach(el=>{
  const w=+el.dataset.wire;
  el.onpointerdown=e=>{
   el.setPointerCapture(e.pointerId);
   el.onpointerup=ev=>{
    const rect=el.getBoundingClientRect();
    if(!s.spatial&&(ev.clientX<rect.left-6||ev.clientY<rect.top-6))map?.drop(ev,w);
   };
  };
  el.onclick=()=>{if(!el.isConnected)return;s.wire=s.wire===w?null:w;s.sel=-1;s.move=false;map?.paint();controls();};
 });
 $('aside').scrollTop=old;
}
function papers(records=s.records){
 const last=records.at(-1),own=last.who==='Studente';
 $('#vsStage').innerHTML=`<div class="vs-row vs-paperbar">${btn('letto','‹ Paziente')}${btn('ecg','Montaggio')}${btn('review','Consegna')}</div>
 ${last.repeat&&own?`<div class="vs-feedback" role="status"><b>Tutor</b>　${feedback}</div>`:''}
 ${last.technical||last.limit?`<p>${last.technical?'Apparecchio · contatto insufficiente. ':''}${last.limit?'Simulatore · combinazione fuori modello. ':''}${last.unavailable.length?'Canali indisponibili · '+last.unavailable.join(', '):''}</p>`:''}
 ${!own&&last.who==='Collega'?'<p>ECG in consegna. Valuta se utilizzarlo o rieseguire l’esame.</p>':''}
 <div id="vsSheets"></div>${aux?.archiveLinks()||''}<label>Interpretazione e differenze fra fogli<textarea id="vsCompare" rows="2" placeholder="Che cosa è cambiato? Su quali derivazioni?"></textarea></label>${btn('compare','Annota interpretazione')}`;
 $('#vsCompare').value=s.notes.compare||'';$('#vsCompare').oninput=e=>s.notes.compare=e.target.value;
 root.VisitaFoglio.sheets($('#vsSheets'),records,download);
}
function review(){
 $('#vsStage').innerHTML=`<div class="vs-report"><h2>Passaggio di consegne</h2>
 ${['Situazione e priorità','Precedenti','Valutazione e limiti','Prossima azione'].map((l,i)=>`<label>${l}<textarea rows="2" data-note="${i}"></textarea></label>`).join('')}
 ${btn('finish','Concludi e apri il debrief','hot')} ${btn('letto','Continua la visita')}</div>`;
 $('#vsStage').querySelectorAll('[data-note]').forEach(t=>{t.value=s.notes[t.dataset.note]||'';t.oninput=()=>s.notes[t.dataset.note]=t.value;});
 $('aside').innerHTML='<h3>Cronologia</h3>'+timeline();
}
function timeline(){
 return s.log.filter(l=>l.type!=='tecnica').map(l=>`<details><summary>${fmt(l.at)}　${esc(l.action)}</summary>${esc(String(l.result))}</details>`).join('');
}
function finish(){
 if(s.pending)return notice('Acquisizione in corso. Puoi tornare alla visita o attendere il foglio.');
 aux?.visible(false,'fine');
 s.done=true;save();page='fine';host.dataset.page=page;tools();
 $('#vsStage').innerHTML=`<div class="vs-report"><span class="vs-tag">REVISIONE · SCENARIO SINTETICO</span><h2>${esc(c.dx)}</h2><p>${esc(c.why)}</p>
 ${s.records.map((r,i)=>`<details><summary>Foglio ${r.label} · ${r.who} · ${r.repeat?'da rivalutare':'tecnica adeguata'}</summary>
 <p>${r.limit?'Una o più sedi sono fuori modello.':r.technical?'Almeno un contatto era insufficiente.':r.repeat?'Rivedi la tecnica prima di interpretare.':'Nessun errore di sede rilevato.'}</p><p>${Object.keys(r.art).filter(k=>r.art[k]).join(' · ')}</p>
 <details><summary>1 · Controlla le famiglie di derivazioni</summary>Gli arti definiscono il piano frontale. Il riferimento precordiale è la media dei tre arti attivi.</details>
 <details><summary>2 · Verifica i singoli collegamenti</summary>${root.VisitaRevisione.diagram(r,s)}<p>${r.issue.join(' · ')}</p>${r.map.map((p,j)=>`<p>${E.sites[j]} · ${E.refs[j]} → ${E.sites[p.i]||'—'} (${p.type})</p>`).join('')}</details>
 <details><summary>3 · Interpreta la conseguenza elettrica</summary>${root.VisitaRevisione.reason(r)||'<p>La qualità tecnica consente di procedere con l’interpretazione clinica.</p>'}</details><select data-native aria-label="Cambia un solo elemento" id="vsChange${i}">${E.sites.concat('Sede V1').map((site,n)=>`<option value="${n}">${site}</option>`).join('')}</select>
 ${btn('one-'+i,'Cambia una cosa sola')} ${btn('rebuild-'+i,'Ricostruisci sullo stesso segmento')} ${btn('beat-'+i,'Rivedi il battito')}</details>`).join('')}
 ${aux?.report()||''}${root.VisitaTutor.ui(true)}${btn('list','Torna alle visite')}</div>`;
 $('aside').innerHTML='<h3>Cronologia</h3>'+timeline();
 aux?.interactive?.();
}
function click(e){
 const b=e.target.closest('[data-do]');if(!b)return;
 const [cmd,i]=b.dataset.do.split('-');
 if(!s&&F.action(cmd,i,{$,list,notice,start}))return;
 if(cmd==='start'||cmd==='resume')return start(+i,cmd==='resume');
 if(cmd==='home'){request++;host.remove();host=null;document.querySelector('#casiHome').hidden=false;return;}
 if(cmd==='clear'){if(confirm('Eliminare solo visite interattive e progressi della visita?'))db().then(d=>{const t=d.transaction('sessioni','readwrite');t.objectStore('sessioni').clear();t.oncomplete=()=>{F.clear();list();};});return;}
 if(!s)return;
 const pad=s.pads[s.sel];
 switch(cmd){
  case 'list':list();break;
  case 'cam':body?.inquadra(i);body?.aggiorna(0);break;
  case 'panel':host.classList.toggle('collapse');body?.misura();break;
  case 'pause':s.paused=!s.paused;prev=0;tools();visibility(active);notice(s.paused?'Tempo clinico in pausa.':'Tempo clinico attivo.');break;
  case 'save':save(true);break;
  case 'tutor':root.VisitaTutor.run(ctx);break;
  case 'json':{
   const exportData=s.done?s:{time:s.ms,log:s.log,pads:s.pads,records:s.records.map(({at,pads,art,leads,who})=>({at,pads,art,leads,who})),extensions:s.extensions.map(({at,pads,kind,leads,labels})=>({at,pads,kind,leads,labels})),clips:s.clips.map(({pose,at})=>({at,plane:pose.plane,settings:pose.settings}))};
   download(new Blob([JSON.stringify(exportData,(k,v)=>ArrayBuffer.isView(v)?Array.from(v):v)],{type:'application/json'}),'Visita.json');break;
  }
  case 'help':s.help=true;log('Richiesta di aiuto','Équipe allertata','priorità');notice('Équipe allertata. Continua la valutazione.');break;
  case 'q':ask(H.topics[i][0]);break;
  case 'ask':ask($('#vsAsk input').value);break;
  case 'consent':s.consent=true;log('Spiegazione e consenso',s.state.pz.cosc==='incosciente'?'Non esprimibile · contesto di emergenza':'«D’accordo, procediamo.»','storia');talk();break;
  case 'ready':if(!s.consent&&s.state.pz.cosc!=='incosciente')return notice('Spiega la manovra e chiedi il consenso.');s.ready=!s.ready;posture();log(s.ready?'Cute preparata, telo in posizione':'Torace ricoperto');talk();break;
  case 'letto':case 'ecg':case 'review':case 'fogli':go(cmd);break;
  case 'wire':s.wire=null;controls();map?.paint();break;
  case 'spatial':s.spatial=!s.spatial;go('ecg');break;
  case 'zoom':if(map){if(s.spatial){s.spatial=false;go('ecg');}s.zoom=((s.zoom||0)+1)%4;zoom();controls();}break;
  case 'ribs':if(s.spatial){s.spatial=false;go('ecg');}s.ribs=!s.ribs;log('Palpazione dei reperi');controls();map?.paint();break;
  case 'standard':s.aha=!s.aha;controls();map?.paint();break;
  case 'move':s.move=!s.move;s.wire=null;controls();break;
  case 'unplug':pad.wire=null;log('Cavo scollegato');controls();map?.paint();break;
  case 'remove':s.pads.splice(s.sel,1);s.sel=-1;log('Adesivo rimosso');controls();map?.paint();break;
  case 'record':
   if(s.paused)return notice('Riprendi il tempo per registrare.');
   if(!s.ready&&s.pads.length)return notice('Riapri il telo per accedere ai contatti.');
   if(s.pending)return;
   s.pending=record('Studente');log('Avvio registrazione');go('ecg');break;
  case 'compare':log('Interpretazione',s.notes.compare||'','ipotesi');save(true);break;
  case 'finish':finish();break;
  case 'rebuild':{
   const r=s.records[i],fixed=E.acquire(r.seg,E.clean(),r.art);
   go('fogli');papers([r,{...r,...fixed,who:'Ricostruzione didattica · solo montaggio standard',label:'R'}]);break;
  }
  default:aux?.action(cmd,i,b);
 }
}
const ctx={get body(){return body;},get s(){return s;},get c(){return c;},get stream(){return stream;},get page(){return page;},get host(){return host;},get eco(){return eco;},set eco(v){eco=v;},$,btn,go,notice,log,save,fmt,posture,bootStream,download,papers,finish,catalog};
document.addEventListener('visibilitychange',()=>{prev=0;if(!s)return;if(document.hidden){save();aux?.silence();}aux?.visible(active&&!document.hidden&&!s.paused,page);});
root.addEventListener('pagehide',()=>save());
root.addEventListener('resize',()=>body?.misura());
root.ISO_VISITA={launch,visibility,open:()=>!!host,context:()=>root.VisitaTutor.context(c,s,page==='fine')};
})(window);
