export const MODULES={trace:'Tracciato',theory:'Teoria',atlas:'Atlante',cmp:'Confronta',cor:'Coronarie',anat:'Fisiologia',heart:'Anatomia',eco:'Eco',quiz:'Quiz',casi:'Casi clinici'};
const short=(v,n=700)=>typeof v==='string'?v.slice(0,n):v;
const round=n=>Number.isFinite(n)?Number(n.toFixed(3)):null;
const clean=v=>typeof v==='number'?round(v):Array.isArray(v)?v.slice(0,20).map(clean):
  v && typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([,n])=>n!==undefined).map(([k,n])=>[k,clean(n)])):short(v);
function fact(value,origin,source,unit){
  return value==null?{origine:'mancante',fonte:source}:{valore:clean(value),origine:origin,fonte:source,...(unit?{unita:unit}:{})};
}
const sim=(v,s,u)=>fact(v,'simulato',s,u), calc=(v,s,u)=>fact(v,'calcolato',s,u);
const read=(v,s,u)=>fact(v,'misurato',s,u), kb=(v,s)=>fact(v,'didattico',s);
export function intervals(m) {
  if(!m)return {disponibilita:'mancante'};
  const source=m.state==='campionato'?'picchi rilevati sul segmento registrato':'eventi del generatore ECG';
  const o={stato:m.state};
  for(const [key,unit] of Object.entries({hr:'bpm',rr:'ms',pr:'ms',qrs:'ms',qt:'ms',qtcB:'ms',qtcF:'ms'})){
    o[key]=(key.startsWith('qtc')||key==='hr'?calc:read)(m[key],source,unit);
  }
  if(m.prNote)o.notaPR=m.prNote;
  return o;
}
function ecg(raw,teaching) {
  const d={quadro:sim(raw.nome,'scenario selezionato'),ritmo:sim([raw.ritmo,raw.atriale].filter(Boolean).join(' ')||null,'configurazione attiva'),
    calibrazione:sim(raw.calibrazione,'comandi visualizzazione'),ondaT:sim(raw.ondaT,'forma e vettore T impostati nel generatore'),
    plateauST:sim(raw.plateauST,'vettore ST impostato nel generatore; ampiezza prima della proiezione sulle derivazioni'),
    derivazione:sim(raw.derivazione,'monitor'),intervalli:intervals(raw.intervalli),parametriImpostati:sim(raw.parametri,'controlli del preset'),
    dispositivo:sim(raw.dispositivo,'modulo dispositivi')};
  if(teaching && raw.scheda){
    const c=raw.scheda;
    d.riferimento=kb({definizione:c.def,meccanismo:c.meccanismo,morfologia:c.guarda,derivazioni:raw.derivazioni,soffioTipico:c.soffio,
      criteri:c.criteri?.slice(0,3),differenziale:c.dd?.slice(0,2)},'scheda didattica dello scenario');
  }
  return d;
}
function echo(raw,geometry,hemo) {
  if(!raw?.pronto)return {disponibilita:'geometria non ancora pronta'};
  const out={quadro:sim(raw.quadro,'preset Eco'),lesione:sim(raw.lesione,'valvola simulata'),fc:sim(raw.frequenza,'orologio Eco','bpm'),
    bersaglio:sim(raw.nomeBersaglio,'selettore delle viste'),proiezioneOttenuta:calc(raw.vistaOttenuta,'controllo geometrico di allineamento')};
  if(geometry)Object.assign(out,{finestra:raw.finestra,allineata:raw.allineata,piano:calc(raw.piano,'piano del fascio P: marker u, profondità d, normale n'),
    angoli:sim(raw.angoliGradi,'comandi della sonda','°'),guida:calc(raw.guida,'guida geometrica corrente'),
    struttureVisibili:calc(raw.struttureVisibili,'etichette ammissibili nel settore e nella maschera del sangue'),
    selezione:raw.strutturaSelezionata,repereIdeale:kb(raw.repereIdeale,'guida della vista bersaglio')});
  if(hemo)Object.assign(out,{fase:raw.fase,modalita:raw.doppler,color:sim(raw.color,'impostazioni Color'),mMode:raw.mMode,
    cw:calc(raw.cw,'Doppler continuo sul fascio attuale'),pw:calc(raw.pw,'campione Doppler al gate'),calibri:read(raw.calibriCm,'calibro manuale nel simulatore','cm'),
    simpson:calc(raw.simpson,'contorni manuali A4C e A2C'),lezione:kb(raw.lezione?.meccanismo,'scheda Eco')});
  if(hemo){
    const vol=raw.simpson;
    const valid=vol && Number.isFinite(vol.vtdMl) && Number.isFinite(vol.vtsMl) && vol.vtdMl>vol.vtsMl && vol.vtsMl>=0;
    const stroke=valid?vol.vtdMl-vol.vtsMl:null;
    out.volumeSistolicoTotaleVS=calc(stroke,'VTD meno VTS dai contorni Simpson','mL');
    out.portataVolumetricaTotaleVS=calc(stroke!==null && raw.frequenza>0?stroke*raw.frequenza/1000:null,
      'Volume sistolico totale per frequenza Eco. Un rigurgito può ridurre la portata anterograda efficace.','L/min');
  }
  return out;
}
// Il collegamento è fra schede didattiche. Ogni misurazione rimane legata allo scenario che l'ha prodotta.
function correlate(w,name,card,anatomyProfile){
  if(!name)return null;
  const sameTitle=(entry)=>entry.name.toLocaleLowerCase('it')===name.toLocaleLowerCase('it');
  const sc=card || w.ISO_DATA?.SCENARIOS.find(sameTitle)?.card;
  const e=w.ISO_ECO?.schedaTutor?.(name);
  return {quadro:name,definizione:sc?.def || anatomyProfile?.definizione || e?.descrizione,
    meccanismo:sc?.meccanismo || anatomyProfile?.meccanismo,anatomia:anatomyProfile?.sede || sc?.vettori,
    ECG:sc?.guarda,auscultazione:sc?.soffio,eco:e?.descrizione,criteriECG:sc?.criteri?.slice(0,3),
    coperturaAnatomica:anatomyProfile?.tipo,confronto:sc?.dd?.slice(0,2),
    interpretazione:'Attribuisci al paziente solo le osservazioni dello strumento attivo. Qualifica ogni correlato secondo i termini della sua scheda. Se mancano dati sulla frequenza di un reperto, indicalo.'};
}
function childFrame(w,id){try{return w.document.getElementById(id)?.contentDocument;}catch{return null;}}
function anatomy(w,view) {
  const d=childFrame(w,view==='anat'?'anatFrame':w.document.querySelector('#fetalFrame:not([hidden])')?'fetalFrame':'heartFrame');
  if(!d)return {disponibilita:'laboratorio in caricamento'};
  const label=id=>d.getElementById(id)?.selectedOptions?.[0]?.textContent || null;
  if(view==='anat')return {onda:sim(d.getElementById('wName')?.textContent,'vettore selezionato'),asseFrontale:sim(d.getElementById('oA')?.textContent,'controllo Fisiologia'),proiezione:calc(d.getElementById('rF')?.textContent,'proiezione frontale')};
  const id=d.getElementById('pathology-case')?.value;
  const catalog=d.defaultView?.IsoPathologyCatalog;
  const profile=id && catalog?.catalog(w.ISO_DATA?.SCENARIOS||[]).find(entry=>entry.id===id);
  const card=profile?.scenario && w.ISO_DATA?.SCENARIOS.find(s=>s.id===profile.scenario)?.card;
  return {profilo:profile?kb({tipo:profile.preview,famiglia:profile.family,sede:profile.target,definizione:profile.description,
    meccanismo:card?.meccanismo,correlatiECG:card?.guarda,correlatiAuscultatori:card?.soffio,
    limite:d.querySelector('.pathology-limit')?.textContent},'catalogo anatomico e scheda del quadro'):undefined,
    struttura:sim(label('part')||label('fetal-path'),'selezione anatomica'),ritmo:sim(label('rhythm'),'laboratorio anatomico'),
    patologia:sim(d.getElementById('pathology-case')?.value?label('pathology-case'):null,'catalogo Patologia'),
    descrizione:kb(d.querySelector('#pathology-detail p')?.textContent || d.querySelector('#fetal-selection p')?.textContent,'laboratorio anatomico')};
}
const exercises=new WeakMap();
export function resetExercise(w){exercises.delete(w);}
export function caseExercise(w) {
  if(exercises.has(w))return exercises.get(w);
  const pool=w.ISO_DATA.SCENARIOS.filter(s=>s.quiz);
  const random=new Uint32Array(2);w.crypto.getRandomValues(random);
  const sc=pool[random[0]%pool.length], result=w.ISO_QUIZ.create(sc,random[1]);
  const st=new w.ECG.Stream(result.cfg,result.seed);st.ensure(7500);
  const exercise={id:'esercizio-'+random[0]+'-'+random[1],origine:'caso sintetico verificato dal generatore del quiz',
    scenario:sc.name,intervalli:intervals(w.IsoEcgMeasures.read(st,7500)),meccanismo:short(sc.card.meccanismo)};
  exercises.set(w,exercise);return exercise;
}
// Registro chiuso. Nessun nome di funzione o argomento del modello viene risolto sull'oggetto window.
export function snapshot(w,mode,question='') {
  const raw=w.ISO_APP?.contestoTutor() || {view:'eco'};
  const view=raw.view, exam=['esame','tutor'].includes(mode);
  const wantsLink=/(colleg|correla|trasversal|integra|fisiopatolog)/i.test(question);
  const wantsEcho=/(doppler|fluss|gradient|valvol|volume|eiezione|misur|emodin|stenosi)/i.test(question);
  const tools={}, notes=[];let session=view;
  if(view==='trace'){
    tools.ecg=ecg(raw,!exam);session+='.'+raw.id;
    if(wantsLink)notes.push('Il laboratorio Eco ha un proprio scenario. Descrivi i possibili correlati come conoscenza didattica.');
  }
  if(view==='cmp')tools.confronto=raw.confronti.map(s=>({lato:s.lato,nome:s.nome,intervalli:intervals(s.intervalli)}));
  if(view==='eco'){
    const e=w.ISO_ECO?.contestoTutor();tools.eco=echo(e,true,wantsEcho || mode==='eco' || wantsLink);
    session+='.'+[e?.idQuadro,e?.lesione?.id,e?.vistaBersaglio].join('/');
    if(wantsLink)notes.push('Il tracciato del modulo ECG libero appartiene a un altro scenario.');
  }
  if(view==='casi'){
    const c=w.ISO_CASI?.contestoTutor()||{};session+='.'+[c.chiave||c.titolo,c.passo,c.esame].join('/');
    const {intervalli:i,eco:e,chiave,...clinical}=c;
    tools.caso=sim(clinical,'stato corrente del caso e degli esami acquisiti');
    if(i)tools.ecg=intervals(i);
    if(e)tools.eco=echo(e,true,true);
    if(exam && e?.lesione)delete tools.eco.lesione;
    if(exam && tools.eco)delete tools.eco.lezione;
  }
  if(view==='quiz'){tools.quiz={esercizio:raw.esercizio,rispostaData:raw.concluso,intervalli:raw.concluso?intervals(raw.intervalli):null};session+='.'+[raw.esercizio,raw.domanda].join('/');}
  if(view==='cor')tools.coronarie=sim(w.ISO_CORONARIE?.contestoTutor(),'modulo coronarico');
  if(['anat','heart'].includes(view))tools.anatomia=anatomy(w,view);
  if(['atlas','theory'].includes(view))tools.argomento=raw.argomento;
  if(!exam && (wantsLink || mode==='clinico') && ['trace','eco','heart','casi'].includes(view)){
    const name=tools.eco?.lesione?.valore?.nome || tools.eco?.quadro?.valore || tools.anatomia?.patologia?.valore || tools.ecg?.quadro?.valore;
    const profile=correlate(w,name,view==='trace'?raw.scheda:null,tools.anatomia?.profilo?.valore);
    if(profile)tools.correlatiDidattici=kb(profile,'schede del catalogo per il quadro selezionato');
  }
  if(view==='cmp')session+='.'+raw.confronti.map(s=>s.nome).join('/');
  if(tools.anatomia)session+='.'+[tools.anatomia.patologia?.valore,tools.anatomia.struttura?.valore,tools.anatomia.onda?.valore].join('/');
  if(tools.coronarie)session+='.'+[tools.coronarie.valore?.occlusione,tools.coronarie.valore?.sede].join('/');
  if(tools.argomento)session+='.'+tools.argomento;
  if(mode==='casi'){
    const {id,...exercise}=caseExercise(w);session+='.'+id;tools.esercizio=exercise;
    notes.push('Il caso generato è un esercizio separato dal paziente mostrato nel modulo.');
  }
  if(/pression|resistenz|gittata|emodin/i.test(question)){
    const hemoSource='nessuna misura nel modulo corrente';
    tools.emodinamica={pressioneArteriosa:sim(tools.caso?.valore?.pa,'stato del caso','mmHg'),
      pressioniIntracavitarie:read(null,hemoSource),resistenzeVascolari:read(null,hemoSource),gittataCardiaca:read(null,hemoSource)};
    notes.push('I campi null sono mancanti. I gradienti Doppler e i volumi Simpson hanno fonti distinte.');
  }
  return {versione:1,modulo:view,sessione:session,strumenti:clean(tools),note:notes};
}
export function validateContext(s){
  const e=s.strumenti.eco, warnings=[...s.note];
  if(e?.allineata===false)warnings.push('La vista bersaglio non è ancora raggiunta.');
  const m=e?.simpson?.valore;
  if(m?.vtsMl!=null && m?.vtdMl!=null && m.vtsMl>=m.vtdMl)warnings.push('I contorni Simpson richiedono un controllo delle fasi.');
  if(s.modulo==='cmp')warnings.push('I due tracciati appartengono a scenari distinti.');
  const c=s.strumenti.caso?.valore, ecg=s.strumenti.ecg;
  if(c && e?.fc?.valore!=null && c.fc!=null && Number(c.fc)!==e.fc.valore)
    warnings.push('La frequenza impostata nel caso e quella dell’orologio Eco differiscono. Riporta entrambe con la loro origine.');
  if(ecg?.pr?.valore!=null && ecg?.rr?.valore!=null && ecg.pr.valore>=ecg.rr.valore)
    warnings.push('Controlla quale evento atriale è associato al battito misurato prima di interpretare il PR.');
  return warnings;
}

// Unico ingresso del motore agli strumenti di lettura. Il contesto è sempre calcolato dall'app.
export function readClinicalTool(w,request){
  if(!request || request.versione!==1 || request.nome!=='leggi_simulazione' ||
     typeof request.domanda!=='string' || request.domanda.length>2200 ||
     !['professore','tutor','ecg','eco','clinico','esame','correttore','casi','fonti','ripasso'].includes(request.modalita))
    throw Error('Richiesta allo strumento clinico non valida.');
  return snapshot(w,request.modalita,request.domanda);
}
