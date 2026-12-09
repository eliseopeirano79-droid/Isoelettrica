import {MODELS,assetsReady,installAssets,installModel,deleteModel,get} from './storage.mjs';
import {MODULES,snapshot,validateContext,resetExercise} from './context.mjs';
import {WebRuntime,ServerRuntime} from './runtime.mjs';
import {MedicalKnowledgeBase,disciplines} from './knowledge.mjs';
import {MODES,ConversationManager,MedicalAIEngine} from './tutor.mjs';

const toggle=document.getElementById('medicalTutor');
const panel=document.createElement('aside');
panel.id='medicalPanel';panel.hidden=true;panel.setAttribute('aria-label','Tutor medico');
panel.innerHTML=`
<div class="grip" role="separator" aria-label="Dimensione del tutor" tabindex="0"></div>
<header><div><small id="medicalModule"></small><h2>Tutor medico</h2></div><button id="medicalClose" aria-label="Chiudi tutor">Chiudi</button></header>
<div class="medical-body">
  <label>Modalità<select id="medicalMode"></select></label><button id="medicalNewCase" hidden>Nuovo caso sintetico</button>
  <div id="medicalChips" class="row"></div>
  <details id="medicalFacts"><summary>Dati dal simulatore</summary><pre></pre></details>
  <details id="medicalConfig"><summary>Modello e funzionamento offline</summary>
    <label>Esegui il modello su<select id="medicalTransport"><option value="web">Questo dispositivo</option><option value="server">Server locale LiteRT-LM</option></select></label>
    <div id="medicalDevice">
      <label>Processore locale<select id="medicalBackend"><option value="gpu">GPU · WebGPU</option><option value="cpu">CPU · WebAssembly</option></select></label>
      <label>Finestra locale (token)<select id="medicalWindow"><option>2048</option><option>4096</option><option selected>8192</option></select></label>
      <p>MedGemma 2 E4B · 4,69 GB su disco. Google consiglia 12 GB di memoria unificata. Il motore web richiede altri 127 MB.</p>
      <p><a href="https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm" target="_blank" rel="noreferrer">Modello e condizioni HAI-DEF</a></p>
      <label>Componente<select id="medicalKind"><option value="chat">MedGemma 2 E4B</option><option value="embedding">EmbeddingGemma 2 · 485 MB</option></select></label>
      <button id="medicalAssets">Installa motore web</button>
      <label>Token Hugging Face per il download<input type="password" id="medicalHF" autocomplete="off" spellcheck="false"></label>
      <button id="medicalDownload">Scarica pesi ufficiali</button>
      <label>Oppure importa il tuo bundle .litertlm<input type="file" id="medicalWeights" accept=".litertlm"></label>
      <div class="row"><button id="medicalUnload">Libera memoria</button><button id="medicalRemove">Elimina pesi selezionati</button></div>
    </div>
    <div id="medicalServer" hidden><p>Apri Isoelettrica dall’indirizzo del Mac che esegue il server. Da iPad, il testo, i passaggi recuperati e i dati selezionati raggiungono quel Mac tramite HTTPS nella rete locale.</p>
      <label>Codice di abbinamento<input type="password" id="medicalPair" autocomplete="off"></label>
    </div>
    <label>Limite della risposta<select id="medicalTokens"><option>256</option><option>512</option><option selected>1024</option><option>1536</option></select></label>
    <button id="medicalProbe">Verifica con una generazione</button><p class="muted" id="medicalDeviceStatus"></p>
  </details>
  <details id="medicalLibrary"><summary>Biblioteca medica</summary>
    <label>Disciplina<select id="medicalSubject"></select></label>
    <label><input id="medicalSemantic" type="checkbox"> Ricerca semantica con EmbeddingGemma locale</label>
    <button id="medicalPdf">Installa lettore PDF offline</button>
    <label>Importa materiale autorizzato (PDF, TXT, MD)<input type="file" id="medicalDocument" accept=".pdf,.md,.txt"></label>
    <div id="medicalDocs"></div>
  </details>
  <details id="medicalHistory"><summary>Cronologia locale</summary><div></div><button id="medicalClear">Cancella cronologia</button></details>
  <div id="medicalReply"></div>
</div>
<form class="medical-footer"><label for="medicalQuestion">Domanda sul modulo aperto</label>
  <textarea id="medicalQuestion" rows="2" maxlength="2200"></textarea>
  <div class="row"><button class="primary" type="submit">Invia</button><button id="medicalStop" type="button" disabled>Interrompi</button></div>
  <div role="status" id="medicalStatus">Pronto per la configurazione.</div>
</form>`;
document.body.append(panel);
const $=id=>panel.querySelector('#medical'+id), el=(name,txt)=>{const n=document.createElement(name);n.textContent=txt;return n;};
const web=new WebRuntime(message=>status(message)), kb=new MedicalKnowledgeBase(web), history=new ConversationManager(), engine=new MedicalAIEngine(window,kb,history);
let job, stateKey, timer, lastCheck='', lastLocalId='', offlineProof=false, historyTime=0;
const status=message=>{$('Status').textContent=message;};
const noteError=e=>e?.name==='AbortError'?'Operazione interrotta.':e.message || String(e);
const buttons=(host,txt,fn)=>{const b=el('button',txt);b.type='button';b.onclick=fn;host.append(b);return b;};
for(const [v,[label]] of Object.entries(MODES))$('Mode').add(new Option(label,v));
for(const v of disciplines)$('Subject').add(new Option(v,v));
const draftKey='iso.medical.draft';
try{
  $('Question').value=sessionStorage.getItem(draftKey)||'';
  const saved=JSON.parse(localStorage.getItem('iso.medical.preferences')||'{}');
  if(Object.hasOwn(MODES,saved.mode))$('Mode').value=saved.mode;
  if(['256','512','1024','1536'].includes(saved.tokens))$('Tokens').value=saved.tokens;
  if(['gpu','cpu'].includes(saved.backend))web.device=$('Backend').value=saved.backend;
  if(['2048','4096','8192'].includes(saved.window)){$('Window').value=saved.window;web.windowTokens=Number(saved.window);}
  $('Semantic').checked=saved.semantic===true;
}catch{}
$('Question').oninput=()=>{try{sessionStorage.setItem(draftKey,$('Question').value);}catch{}};
panel.addEventListener('change',()=>{try{localStorage.setItem('iso.medical.preferences',JSON.stringify({mode:$('Mode').value,tokens:$('Tokens').value,backend:$('Backend').value,window:$('Window').value,semantic:$('Semantic').checked}));}catch{}});
const suggestions={trace:['Guidami nella lettura di questo ECG.','Collega questo ECG all’ecocardiogramma.'],eco:['Quale struttura sto visualizzando?','Come devo muovere la sonda?','Spiegami il Doppler corrente.'],casi:['Quali dati ho già raccolto?','Fammi ragionare senza dirmi la risposta.'],heart:['Spiega la struttura selezionata.'],anat:['Come si proietta questo vettore?'],cor:['Quale territorio dipende da questo vaso?'],cmp:['Confronta i due tracciati.'],quiz:['Guidami senza dirmi la risposta.']};
function contextPreview(){
  if(panel.hidden)return;
  $('NewCase').hidden=$('Mode').value!=='casi';
  const raw=window.ISO_APP?.contestoTutor() || {view:'eco'};
  $('Module').textContent=MODULES[raw.view] || 'Isoelettrica';
  if(raw.view!==stateKey){
    stateKey=raw.view;$('Chips').replaceChildren();
    for(const text of suggestions[raw.view]||['Spiegami questo reperto.','Mostrami la catena fisiopatologica.'])buttons($('Chips'),text,()=>{$('Question').value=text;$('Question').oninput();$('Question').focus();});
  }
  if($('Facts').open){
    const s=snapshot(window,$('Mode').value==='casi'?'professore':$('Mode').value,$('Question').value);
    $('Facts').querySelector('pre').textContent=JSON.stringify({dati:s.strumenti,note:validateContext(s)},null,2);
  }
}
function resize(delta,absolute=false){
  const narrow=matchMedia('(max-width:850px)').matches, prop=narrow?'--tutor-height':'--tutor-width';
  const dim=narrow?innerHeight:innerWidth, current=narrow?panel.offsetHeight:panel.offsetWidth;
  const low=Math.min(dim*.45,narrow?225:310), high=narrow?dim*.78:Math.min(700,dim*.58);
  const size=Math.round(Math.max(low,Math.min(high,absolute?delta:current+delta)));
  document.body.style.setProperty(prop,size+'px');
  const g=panel.querySelector('.grip');g.setAttribute('aria-orientation',narrow?'horizontal':'vertical');g.setAttribute('aria-valuenow',size);
  g.setAttribute('aria-valuemin',Math.round(low));g.setAttribute('aria-valuemax',Math.round(high));
}
const grip=panel.querySelector('.grip');
grip.onpointerdown=e=>{grip.setPointerCapture(e.pointerId);e.preventDefault();};
grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId))resize(matchMedia('(max-width:850px)').matches?innerHeight-e.clientY:innerWidth-e.clientX,true);};
grip.onkeydown=e=>{if(['ArrowLeft','ArrowUp','ArrowDown','ArrowRight'].includes(e.key)){resize(['ArrowLeft','ArrowUp'].includes(e.key)?24:-24);e.preventDefault();}};
function openPanel(open){
  panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));document.body.classList.toggle('tutor-open',open);
  clearInterval(timer);
  if(open){contextPreview();resize(0);$('Question').focus();refresh().catch(e=>status(noteError(e)));timer=setInterval(contextPreview,800);}
  else toggle.focus();
}
toggle.onclick=()=>openPanel(panel.hidden);$('Close').onclick=()=>openPanel(false);
panel.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();openPanel(false);}};
$('Facts').ontoggle=contextPreview;$('Mode').onchange=contextPreview;
$('NewCase').onclick=()=>{resetExercise(window);$('Reply').replaceChildren();status('Nuovo caso pronto per la prossima domanda.');};
const runtime=()=>$('Transport').value==='web'?web:new ServerRuntime($('Pair').value);
async function refresh(){
  const local=$('Transport').value==='web', md=await get('models',$('Kind').value);
  let desc=md?(md.official?'Checkpoint ufficiale':'Bundle importato')+' · '+md.name+' · SHA-256 '+md.sha256.slice(0,12):'Pesi selezionati assenti';
  if(local){
    desc+=' · '+(await assetsReady('litert')?'motore in cache':'motore da installare');
    if($('Kind').value==='chat' && md?.sha256===lastLocalId && offlineProof)desc+=' · generazione verificata senza rete';
  }else desc='Server '+(new ServerRuntime().place || 'da aprire dal Mac')+' · il modello è identificato dal registro del server';
  $('DeviceStatus').textContent=desc+(lastCheck?' · '+lastCheck:'');
  $('Device').hidden=!local;$('Server').hidden=local;
}
$('Window').onchange=()=>{web.unload();web.windowTokens=Number($('Window').value);lastCheck='';offlineProof=false;refresh().catch(e=>status(noteError(e)));};
$('Backend').onchange=()=>{web.unload();web.device=$('Backend').value;lastCheck='';offlineProof=false;refresh().catch(e=>status(noteError(e)));};
$('Transport').onchange=()=>{lastCheck='';refresh().catch(e=>status(noteError(e)));};$('Kind').onchange=()=>refresh().catch(e=>status(noteError(e)));
async function execute(label,fn){
  if(job)return;
  job=new AbortController();const signal=job.signal;
  $('Stop').disabled=false;
  for(const n of panel.querySelectorAll('form button[type=submit],#medicalConfig input,#medicalConfig select,#medicalConfig button,#medicalLibrary input,#medicalLibrary button,#medicalMode,#medicalNewCase'))n.disabled=true;
  status(label);
  try{const msg=await fn(signal);status(msg||'Completato.');}
  catch(e){status(noteError(e));}
  finally{
    job=null;for(const n of panel.querySelectorAll('form button[type=submit],#medicalConfig input,#medicalConfig select,#medicalConfig button,#medicalLibrary input,#medicalLibrary button,#medicalMode,#medicalNewCase'))n.disabled=false;
    $('Stop').disabled=true;await refresh().catch(()=>{});
  }
}
$('Stop').onclick=()=>job?.abort();
$('Unload').onclick=()=>{web.unload();status('Memoria del motore web liberata.');};
$('Remove').onclick=()=>execute('Eliminazione pesi…',async()=>{web.unload();await deleteModel($('Kind').value);lastCheck='';offlineProof=false;return 'Pesi selezionati eliminati.';});
for(const [id,group] of [['Assets','litert'],['Pdf','pdf']])$(id).onclick=()=>execute('Installazione componenti…',async signal=>{
  await installAssets(group,signal,(i,n)=>status('Installazione componenti '+i+' / '+n));return 'Componenti disponibili offline.';
});
function installWeights(file){
  const token=$('HF').value.trim();$('HF').value='';
  return execute('Preparazione dei pesi…',async signal=>{
    const md=await installModel($('Kind').value,{file,token,signal,progress:(v,n)=>status('Memorizzazione pesi · '+Math.floor(100*v/n)+'%')});
    web.unload();lastCheck='';offlineProof=false;return 'Pesi disponibili su disco · '+md.name;
  });
}
$('Download').onclick=()=>installWeights();$('Weights').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)installWeights(f);};
$('Probe').onclick=()=>execute('Caricamento e generazione di prova…',async signal=>{
  const r=runtime(),offline=!navigator.onLine;let out='';
  const name=await r.generate([{role:'user',content:'Rispondi con una sola parola italiana: cuore.'}],{signal,tokens:32,onText:t=>{out+=t;}});
  if(!out.trim())throw Error('Il motore non ha prodotto testo.');
  lastCheck='Generazione riuscita · '+name;
  if(r===web){lastLocalId=(await get('models','chat')).sha256;offlineProof=offline&&!navigator.onLine;}
  return lastCheck;
});
async function libraryList(){
  const host=$('Docs');host.replaceChildren();
  for(const doc of await kb.list()){
    const item=el('div',doc.title+' · '+doc.subject+' · '+doc.rows.length+' passaggi · '+(doc.embedding?'semantico':'testuale')+' · '+doc.revision.slice(0,8)+' ');
    buttons(item,'Elimina',()=>execute('Eliminazione documento…',async()=>{await kb.delete(doc.id);await libraryList();return 'Documento eliminato.';}));host.append(item);
  }
}
$('Document').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)execute('Indicizzazione locale…',async signal=>{
  await kb.import(file,$('Subject').value,{signal,semantic:$('Semantic').checked,progress:(i,n)=>status('Vettori locali '+i+' / '+n)});
  await libraryList();return 'Documento indicizzato.';
});};$('Library').ontoggle=()=>{if($('Library').open)libraryList().catch(e=>status(noteError(e)));};
function renderTurn(turn){
  const host=$('Reply');host.replaceChildren();
  const a=el('article','');a.append(el('small',[MODULES[turn.module]||turn.module,turn.contextTitle,MODES[turn.mode][0],turn.model].filter(Boolean).join(' · ')),el('h3',turn.question));
  const body=el('div',turn.answer);body.className='answer';a.append(body);
  for(const ref of turn.refs||[])buttons(a,'['+ref.tag+'] '+ref.title+' · '+ref.loc,async()=>{
    try{const d=await get('documents',ref.doc);if(!d || d.revision!==ref.revision)throw Error('Questa versione è stata eliminata o sostituita.');
      a.append(el('blockquote',d.rows[ref.index].text));}catch(e){status(noteError(e));}
  });
  if(turn.proposal){
    const b=buttons(a,turn.proposal.label,()=>{try{const undo=turn.proposal.apply();b.disabled=true;const u=buttons(a,'Annulla modifica',()=>{try{undo();u.disabled=true;}catch(e){status(noteError(e));}});}
      catch(e){status(noteError(e));}});
  }
  host.append(a);
}
async function showHistory(){
  const stamp=++historyTime,rows=await history.history();if(stamp!==historyTime)return;
  const host=$('History').querySelector('div');host.replaceChildren();
  for(const t of rows.reverse())buttons(host,t.question,()=>renderTurn(t));
}
$('History').ontoggle=()=>{if($('History').open)showHistory().catch(e=>status(noteError(e)));};
$('Clear').onclick=()=>execute('Cancello la cronologia…',async()=>{await history.clear();$('Reply').replaceChildren();await showHistory();return 'Cronologia cancellata.';});
panel.querySelector('form').onsubmit=e=>{
  e.preventDefault();const question=$('Question').value;if(!question.trim())return;
  execute('Lettura del contesto e caricamento del modello…',async signal=>{
    const out=el('article','');out.className='answer';$('Reply').replaceChildren(out);
    try{
      const turn=await engine.ask({mode:$('Mode').value,question,runtime:runtime(),tokens:Number($('Tokens').value),signal,
        semantic:$('Semantic').checked,onText:text=>{status('Generazione in corso…');out.textContent=text;}});
      renderTurn(turn);$('Question').value='';$('Question').oninput();if($('History').open)await showHistory();return 'Risposta completata · '+turn.model;
    }catch(error){out.remove();throw error;}
  });
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){job?.abort();web.unload();}});
