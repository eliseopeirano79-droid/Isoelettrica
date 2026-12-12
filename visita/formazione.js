/* Registro locale separato per le stazioni e per una guardia a tre chiamate. */
(function(root){
'use strict';
const key='iso-visite-progress-1';
function read(){
 try{return JSON.parse(localStorage.getItem(key))||{rows:[]};}catch{return {rows:[]};}
}
function save(p){try{localStorage.setItem(key,JSON.stringify(p));}catch{}}
function clear(){try{localStorage.removeItem(key);}catch{}}
function note(s){
 if(!s)return;
 const p=read();
 if(s.shift&&p.turn?.uid===s.shift){
  p.turn.stats[s.index]={at:s.ms,pending:s.labs.filter(a=>!a.ready).length,done:!!s.done,priority:s.priority,notes:[0,1,2,3].map(i=>s.notes[i]||'')};
 }
 if(s.done&&!s.credited){
  const own=s.records.filter(x=>x.who==='Studente'),apex=s.clips.filter(x=>['a4c','a2c'].includes(x.pose.base.idVista));
  const failed=r=>r.map[4].i!==4||r.map[4].type==='alta';
  for(const [id,arr,miss] of [['v1',own,failed],['apice',apex,x=>x.quality.short]]){
   if(arr.length)p.rows.push({id,index:s.index,first:miss(arr[0]),last:miss(arr.at(-1)),attempts:arr.length});
  }
  p.rows=p.rows.slice(-120);s.credited=true;
 }
 save(p);
}
function ui(catalog,btn,esc,fmt){
 const p=read(),turn=p.turn,priority={urgent:'immediata',early:'precoce',scheduled:'programmata'};
 const patients=[2,9];
 const compare=`<details><summary>Due pazienti, stesso sintomo</summary>
 <div class="vs-pair">${patients.map(i=>`<blockquote>${esc(catalog[i].name)} · ${esc(catalog[i].opening)}</blockquote>`).join('')}</div>
 <label>Quale dato cambierebbe la tua ipotesi prima di vedere gli esami?<textarea id="vsDifference" rows="2"></textarea></label>
 ${btn('reveal','Confronta le storie')}<div id="vsClues" hidden>${patients.map(i=>`<p>${esc(catalog[i].name)} · ${esc(catalog[i].onset)} ${esc(catalog[i].negative)} ${btn('start-'+i,'Visita')}</p>`).join('')}
 <p>Un primo elettrocardiogramma poco informativo non conclude la valutazione. Cerca elementi concordanti o discordanti durante le due visite.</p></div></details>`;
 const duty=`<details ${turn?'open':''}><summary>Turno di guardia</summary>
 ${turn?`<p>Tre chiamate. Scegli la priorità e completa la consegna di ciascuna visita. Il tempo dei pazienti lasciati in attesa resta fermo.</p>
 ${turn.calls.map(i=>{
   const a=turn.stats[i];
   return `<article class="vs-call">${btn('call-'+i,catalog[i].title+' →')} ${a?fmt(a.at)+' · '+(priority[a.priority]||'priorità da definire')+' · '+a.pending+' in attesa':'Nuova chiamata'}
   ${a?.done?'<details><summary>Consegna</summary>'+a.notes.map((v,k)=>'<p>'+['Situazione','Precedenti','Valutazione','Azione'][k]+' · '+esc(v||'—')+'</p>').join('')+'</details>':''}</article>`;
 }).join('')}${btn('endturn','Chiudi turno')}`:btn('turn','Inizia tre chiamate')} </details>`;
 const retry=['v1','apice'].map((id,j)=>{
  const a=p.rows.filter(r=>r.id===id);if(!a.length)return '';
  const count=a.filter(r=>r.first).length;
  return `<p>${j?'Apice':'V1'} · ${a.length} visite · ${count} errori iniziali · ${a.filter(r=>r.first&&!r.last).length} recuperati · ultimi tre esiti ${a.slice(-3).map(r=>r.last?'da rivedere':'adeguato').join(' → ')}
   ${count?btn('retry-'+id,'Riprova in un altro contesto'):''}</p>`;
 }).join('');
 return '<div class="vs-study">'+duty+compare+(retry?'<details><summary>Riprova mirata</summary>'+retry+'</details>':'')+'</div>';
}
function action(cmd,i,ctx){
 const {$,start,list,notice}=ctx,p=read();
 if(cmd==='reveal'){
  if(!$('#vsDifference').value.trim()){$('#vsDifference').focus();return true;}
  $('#vsClues').hidden=false;return true;
 }
 if(cmd==='turn'){
  p.turn={uid:Date.now(),calls:[4,0,3],mode:$('#vsMode').selectedIndex,stats:{}};save(p);list();return true;
 }
 if(cmd==='endturn'){
  if(!confirm('Archiviare la sequenza e togliere le chiamate dalla lista?'))return true;
  delete p.turn;save(p);list();return true;
 }
 if(cmd==='call'&&p.turn){
  start(+i,true,{v:0,m:p.turn.mode,shift:p.turn.uid,group:'guardia/'+p.turn.uid});return true;
 }
 if(cmd==='retry'){
  const row=p.rows.filter(r=>r.id===i).at(-1),pair=i==='v1'?[0,3]:[7,8];
  start(row.index===pair[0]?pair[1]:pair[0],false,{v:2,m:0,group:'esercizio/'+i,goal:i});return true;
 }
 return false;
}
root.VisitaFormazione={note,ui,action,clear,read};
})(globalThis);
