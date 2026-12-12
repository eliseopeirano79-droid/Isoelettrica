/* Contesto costruito per inclusione. Il modello non interpreta comandi,
   non scrive nella visita e non riceve testo libero o oggetti clinici grezzi. */
(function(root){
'use strict';
const fields=['opening','onset','negative','drugs','history','witness','adherence','allergy','trigger','postura','cosc','resp','skin','chest','polso','ox','monitor','circ','pa','k','consult','old'];
function context(c,s,review=false){
 if(!s)return {sezione:'Visita interattiva'};
 const out={sezione:'Visita interattiva',eta:c.person.eta,sesso:c.person.sesso,esame:s.mode===2,
  passo:s.log.length,ingresso:s.log[0]?.result,acquisiti:s.records.length,rilievi:{}};
 for(const k of fields){
  const value=s.known[k];
  if(typeof value==='string')out.rilievi[k]=value;
 }
 if(review&&s.done)out.revisione={diagnosi:c.dx,meccanismo:c.why};
 return out;
}
const follow=['Quando è cominciato il disturbo?','Ha avuto altri sintomi?','Che medicine prende?','Ha mai avuto reazioni a un farmaco?','Le era già capitato?'];
function suggestion(answer){
 const match=/^\s*([1-5])\s*$/.exec(answer);
 return match?follow[+match[1]-1]:'Riformulazione non disponibile. Scegli una domanda manualmente.';
}
function ui(review){
 return `<details class="vs-tutor"><summary>Tutor locale facoltativo</summary>
 <p>Solo con il server MedGemma abbinato al tuo dispositivo. ${review?'Riformula il debrief. Verifica il testo generato con il docente.':'Sceglie fra cinque domande predefinite, usando solo informazioni già raccolte.'}</p>
 <label>Codice di abbinamento<input autocomplete="off" type="password" id="vsToken"></label>
 <button data-do="tutor">${review?'Spiega il meccanismo':'Suggerisci una domanda'}</button>
 <output aria-live="polite" id="vsAssistant"></output></details>`;
}
let job;
function cancel(){job?.abort();job=null;}
async function run(ctx){
 const {s,c,$}=ctx,review=ctx.page==='fine';
 const out=$('#vsAssistant'),field=$('#vsToken');
 if(!out||!field||!review&&s.mode!==0)return;
 const token=field.value;field.value='';
 if(!token.trim()){out.textContent='Inserisci il codice del server locale.';return;}
 cancel();job=new AbortController();const {signal}=job;
 const timer=setTimeout(()=>job?.abort(),60000);
 try{
  out.textContent='Verifico il server locale…';
  const {ServerRuntime}=await import('./runtime.mjs?v=48.1.1');
  signal.throwIfAborted();let answer='';
  const msg=review?'Spiega in italiano solo il meccanismo già descritto. Non aggiungere diagnosi, dosi o consigli.':
   'Scegli una sola domanda ancora utile. Rispondi con il solo numero. '+follow.map((x,i)=>(i+1)+' '+x).join(' ');
  await new ServerRuntime(token).generate([{role:'system',content:msg},{role:'user',content:JSON.stringify(context(c,s,review))}],
   {signal,tokens:review?320:8,onText(t){answer+=t;}});
  out.textContent=review?'Testo generato · '+answer:suggestion(answer);
 }catch{out.textContent='Tutor locale non disponibile. Il percorso didattico resta attivo.';}
 finally{clearTimeout(timer);if(job?.signal===signal)job=null;}
}
const api={context,suggestion,ui,cancel,run};
if(typeof module!=='undefined')module.exports=api;else root.VisitaTutor=api;
})(globalThis);
