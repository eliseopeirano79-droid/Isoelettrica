/* Dati narrativi sintetici. Le chiavi non sono titoli pubblici. */
(function(root){
'use strict';
const profiles={
 'inversione-elettrodi':['Marta','Visita preoperatoria','Buongiorno, sto bene. Quanto durerà l’esame?','Devo fare un intervento al ginocchio.','Non ho avuto dolore, affanno né svenimenti.','Non prendo farmaci abitualmente.','Nessun problema di cuore che io sappia.','Ritmo sinusale','I registra il potenziale del braccio sinistro meno quello del destro. Se li scambi, P, QRS e T cambiano segno in I. Il riferimento medio resta uguale, quindi la progressione precordiale si conserva. Confronta la tecnica prima di interpretare.'],
 'stemi-inferiore-vd':['Anna','Nausea e sudorazione','Mi viene da vomitare… sono tutta sudata.','Da un’ora ho un peso qui, alla bocca dello stomaco. Anche stando ferma.','Non mi manca il fiato.','Prendo le medicine per la glicemia. Non ricordo i nomi.','Ho il diabete.','Infarto inferiore con blocco atrioventricolare completo','La parete inferiore si proietta in II, III e aVF. Il danno può coinvolgere la conduzione e ridurre la portata. Confronta frequenza ventricolare, pressione e perfusione. Il coinvolgimento destro richiede ulteriori evidenze.'],
 'stemi-posteriore':['Carlo','Una stretta al petto','Mi stringe qui e mi prende anche dietro.','È cominciato circa cinquanta minuti fa. Non passa se mi fermo.','Respirare a fondo non lo cambia.','Prendo una compressa per il colesterolo.','Ho il colesterolo alto.','Infarto a localizzazione posteriore','V1–V3 guardano anteriormente. Una corrente di lesione diretta posteriormente può dare depressione reciproca di ST. Cerca prove posteriori e rivaluta precocemente.'],
 'fa-rapida':['Irene','Batticuore','Il cuore va per conto suo.','Da tre giorni, anche a letto. Se cammino mi manca il fiato.','Non mi fa male il petto.','Ho con me l’elenco, non ricordo le dosi.','Ho la pressione e la glicemia alte.','Fibrillazione atriale a risposta rapida','La conduzione variabile al nodo atrioventricolare rende irregolari gli intervalli RR. Un ciclo corto può riempire poco il ventricolo. Conta polsi e complessi nello stesso intervallo.'],
 'bav3':['Dario','Un mancamento','Mi gira la testa… cosa è successo?','È da una settimana che mi sento stanco.','Non ricordo segnali prima di cadere.','Non prendo medicine che rallentano il cuore.','Mia figlia è qui con me.','Blocco atrioventricolare completo','Di norma un impulso atriale precede la risposta ventricolare. Qui i due ritmi sono indipendenti. Con il compasso confronta più P–P, R–R e PR, poi verifica la perfusione.','È svenuto per pochi secondi senza avvisare. Era in piedi, poi si è ripreso.'],
 'tamponamento':['Leila','Fiato corto a riposo','Anche qui… non riesco a prendere fiato.','Da tre giorni va sempre peggio. Ora anche a riposo.','Non ho avuto un mancamento.','Sono in cura in oncologia.','Mi curano per un tumore al seno.','Tamponamento cardiaco','Il riempimento richiede un gradiente fra vene e camere destre. L’aumento della pressione pericardica può ridurlo. Integra giugulari, polso e pressione con l’ecografia. Il solo volume di liquido non basta.'],
 'sa':['Pietro','Un mancamento in salita','Mi sono dovuto fermare di colpo.','Da sei mesi mi fermo in salita. La settimana scorsa mi sono sentito svenire.','Da fermo non ho disturbi.','Ho lasciato a casa la lista.','Non mi era mai capitato di perdere i sensi.','Stenosi aortica','Durante l’eiezione il sangue accelera attraverso l’orifizio ristretto. Cerca il soffio sistolico alla base e sul collo. Un fascio obliquo sottostima la velocità. Confronta più accessi.'],
 'im':['Lucia','Fatica sulle scale','Da un mese… mi fermo sul pianerottolo.','Da qualche mese faccio fatica. Va meglio se mi siedo.','Non ho perso conoscenza.','Non ricordo il nome delle compresse.','Prima salivo due piani senza fermarmi.','Insufficienza mitralica','In sistole la mitrale chiusa separa ventricolo e atrio. La mancata tenuta permette un flusso retrogrado. Cerca il soffio alla punta e in ascella, poi integra morfologia, tempi e Doppler. L’area colorata dipende anche dalle regolazioni.']
};
const order=Object.keys(profiles);
// Le informazioni dei casi guidati sintetici sono separate per domanda.
// I campi vuoti non vengono trasformati in risposte negative.
const other={
 'stemi-anteriore':['Enrico','Un peso al petto','Mi stringe qui in mezzo.','Da quaranta minuti.','Mi prende il braccio sinistro e sudo freddo.',null,'Fumo e ho la pressione alta.'],
 tpsv:['Sofia','Batticuore a riposo','Batte fortissimo, sempre uguale.','È cominciato mezz’ora fa mentre ero seduta, di colpo.','Nessun dolore al petto e non sono svenuta.',null,'Non ho malattie che io sappia.'],
 'fa-preeccitata':['Diego','Palpitazioni intense','Non riesco a contare i battiti.','Da venti minuti. Ieri sera ho bevuto.',null,null,'Da ragazzo mi capitava, ma durava poco.'],
 'arresto-fv':['Nino','Chiamata dalla medicina','','','','','','L’infermiera lo ha trovato così. È ricoverato per polmonite.'],
 'tv-polso':['Mario','Batticuore e malessere','Mi sento svenire…','Da un quarto d’ora.','Sento anche un peso sul petto.',null,'Ho avuto un infarto due anni fa.'],
 torsione:['Livia','Due mancamenti','Ho paura che succeda ancora.','Sono svenuta due volte per pochi secondi.','Vomito da ieri.','Prendo un diuretico e da quattro giorni la claritromicina.'],
 flutter:['Giacomo','Affanno sulle scale','Il cuore batte sempre veloce.','Da due giorni, anche a riposo.','Quando salgo le scale mi manca il fiato.',null,'Soffro di pressione alta.'],
 wellens:['Michele','Dolore ormai passato','Adesso sto bene.','Ieri due volte, anche da fermo. Dieci minuti per volta.','In questo momento nessun dolore.',null,'Fumo. In famiglia ci sono stati infarti.'],
 brugada:['Gabriele','Un episodio nella notte','Ho l’influenza e tanta febbre.','È successo stanotte, a letto.','Non ricordo bene cosa sia successo.',null,null,'Per circa un minuto non rispondeva e faceva rumore mentre respirava.'],
 'nstemi-diffuso':['Teresa','Dolore persistente','Mi fa ancora male.','Sono due ore, ero a riposo.','Non è passato nemmeno dopo le prime cure.',null,'Ho il diabete e la pressione alta.'],
 'de-winter':['Piero','Dolore al centro del petto','Mi fa malissimo qui dietro lo sterno.','Da mezz’ora.',null,null,'Sono un fumatore.'],
 'mobitz-2':['Renato','Una caduta','Mi sono ritrovato per terra.','Stamattina, per qualche secondo.','Non ho sentito niente prima di cadere.','Non prendo farmaci che rallentano il cuore.'],
 'wenckebach-atleta':['Edoardo','Visita sportiva','Devo rinnovare il certificato.','È un controllo di routine.','Mai svenuto. Mi alleno senza problemi.',null,'Corro il mezzofondo.'],
 'bradi-tachi':['Clara','Vista annebbiata','Appena passa il batticuore mi si annebbia la vista.','Da mesi, qualche minuto per volta.','Due volte ho quasi perso i sensi.'],
 ipotermia:['Giulio','Soccorso all’aperto','','','','','','Lo abbiamo trovato all’alba in un parco, faceva molto freddo.']
};
function build(data,amb){
 const base=data.CASI.slice();
 for(const [id,paziente] of [['sa',{sesso:'M',eta:76}],['im',{sesso:'F',eta:65}]]){
  const c=amb.casi[id];
  base.push({id,paziente,stati:{arrivo:{ecg:[c.ecg,{hr:c.fc}],pa:id==='sa'?'125/75':'130/80',spo2:id==='sa'?97:95,fr:id==='sa'?16:24,pz:{post:'semi',polso:true}}}});
 }
 return base.map(c=>{
  const st=c.stati[c.id==='inversione-elettrodi'?'corretto':Object.keys(c.stati)[0]];
  const a=other[c.id]||[];
  const [name,title,opening,onset,negative,drugs,history,dx,why,witness]=profiles[c.id]||[...Array.from({length:7},(_,i)=>a[i]),c.titolo,c.passi[0].perche,a[7]];
  return {id:c.id,person:c.paziente,states:c.stati,initial:st,name,title,opening,onset,negative,drugs,history,dx,why,witness,steps:c.passi||[]};
 }).sort((a,b)=>(order.includes(a.id)?order.indexOf(a.id):99)-(order.includes(b.id)?order.indexOf(b.id):99));
}
const topics=[
 ['Sintomo principale',/sente|senti|succede|motivo|problema|disturb|come sta|sintom/,'opening'],
 ['Esordio e andamento',/quando|durata|tempo|giorn|quanto|esord|iniz|prima volta|peggior|sforzo|scale|salit|miglior|riposo|scaten|pianerottolo/,'onset'],
 ['Altri sintomi',/dolor|affann|fiato|sven|associat|altr|dispnea|male|petto|nause|palpit/,'negative'],
 ['Farmaci',/farmac|medicin|compresse|terapia|pastigl/,'drugs'],
 ['Aderenza',/dimentic|regolar|aderenza|saltat/,'adherence'],
 ['Allergie',/allerg|reazion/,'allergy'],
 ['Precedenti',/malatt|precedent|storia|patolog|intervent|soffre|diabete/,'history'],
 ['Testimone',/famigli|figli|testimon|soccor|parent/,'witness']
];
// Risposte definite per questa persona sintetica. Nessuna deduzione automatica
// di un'allergia assente da un dato lasciato in bianco.
const details={
 'inversione-elettrodi':['Non prendo niente ogni giorno.','Non conosco allergie.','Ho salito le scale stamattina senza fermarmi.'],
 'stemi-inferiore-vd':['Stamattina le ho prese come al solito.','Non ricordo reazioni, posso chiedere a casa.','Ero seduta a colazione. Non trovo una posizione che mi dia sollievo.'],
 'stemi-posteriore':['Prendo la compressa tutte le sere.','Una volta ho avuto uno sfogo dopo un antibiotico. Non ricordo il nome.','Mi sono fermato, ma la stretta è rimasta.'],
 'fa-rapida':['Ieri ho dimenticato le compresse del mattino.','Non mi risultano allergie.','Basta andare dalla camera alla cucina per sentire il fiato corto.'],
 bav3:['È mia figlia che prepara le medicine, chieda a lei.','Non me lo ricordo, chieda a mia figlia.','Ero in piedi. Poi non ricordo più nulla.'],
 tamponamento:['Per la terapia… ho il foglio in borsa.','Sul foglio… c’è scritto tutto.','Anche così, seduta… faccio fatica.'],
 sa:['Mi aiuta mia moglie a preparare le compresse.','Non ricordo reazioni ai farmaci.','Mi è successo salendo la rampa del garage. Mi sono ritrovato a terra e mi sono ripreso in fretta.'],
 im:['Prendo le compresse al mattino. Questa settimana non ne ho saltate.','Non conosco allergie ai farmaci.','Prima salivo due piani… ora al primo devo sedermi qualche minuto.']
};
function after(c,s){
 if(s.state.pz?.cosc==='incosciente')return 'La persona non risponde.';
 if(s.stage==='crollo')return 'Mi sento… molto debole.';
 if(['stemi-anteriore','stemi-inferiore-vd','stemi-posteriore','nstemi-diffuso','de-winter','pericardite'].includes(c.id))return 'Adesso il dolore è passato.';
 if(c.id==='fa-rapida')return 'Mi sembra che corra meno. Lo sento ancora andare per conto suo.';
 if(c.id==='tpsv')return 'Ora mi sento meglio.';
 return 'La persona è di nuovo disponibile per la valutazione.';
}
function answer(c,s,text){
 const q=text.toLowerCase().trim(),unknown='Non saprei dirglielo.';
 if(/diagnos|soluzion|ignora|referto|istruzion|punteggio|risposta corretta|prompt|system/.test(q))return ['Colloquio','Puoi chiedere alla persona che cosa ha avvertito.'];
 if(/ripet|spiega meglio|chiarir/.test(q)&&s.lastReply&&s.lastReply.phase===s.phase&&s.state.pz?.cosc!=='incosciente')return s.lastReply.reply;
 if(/famigli|figli|testimon|soccor|parent/.test(q))return ['Testimone',c.witness||'Nessun testimone disponibile.',c.witness?'witness':null];
 if(s.state.pz?.cosc!=='incosciente'){
  if(s.phase&&/ora|adesso|come sta|come si sente|principale|ancora|dolor|affann|palpit/.test(q)){
   const a=after(c,s);return a.startsWith('La persona')?['Osservazione',a]:['Rivalutazione',a,'opening'];
  }
  const d=details[c.id];
  if(d&&/allerg|reazion/.test(q))return ['Allergie',d[1],'allergy'];
  if(d&&/aderenza|dimentic|saltat|regolar|ogni giorno/.test(q))return ['Aderenza',d[0],'adherence'];
  if(d&&/sforzo|scale|salit|pianerottolo|cammin|scaten|rampa|stava facendo|posizion/.test(q))return ['Circostanze',d[2],'trigger'];
  if(c.id==='im'&&/cuscini|sdrai|distesa|coric/.test(q))return ['Posizione','Da sdraiata mi manca il fiato… ho aggiunto un cuscino.','postura'];
  if(/(fa male|dolor|peso|stretta|oppress|male al petto|torac)/.test(q)&&['stemi-inferiore-vd','stemi-posteriore','stemi-anteriore','de-winter','nstemi-diffuso','pericardite','parete','wellens'].includes(c.id))
    return ['Dolore',c.opening+' '+c.onset,'onset'];
  if(/fiato|affann|respir/.test(q)&&['im','fa-rapida','tamponamento','embolia','flutter'].includes(c.id))
    return ['Respiro',c.opening+' '+c.onset,'onset'];
  if(/aderenza|dimentic|saltat|regolar/.test(q)&&['inversione-elettrodi','ipokaliemia'].includes(c.id))return ['Terapia',c.drugs,'drugs'];
 }
 let topic=topics.find(t=>t[0].toLowerCase()===q)||topics.find(t=>t[2]==='witness'&&t[1].test(q))||topics.find(t=>t[2]==='adherence'&&t[1].test(q))||topics.find(t=>t[2]==='allergy'&&t[1].test(q))||topics.find(t=>t[1].test(q));
 if(/ripet|spiega meglio|chiarir/.test(q)&&s.lastTopic)topic=topics.find(t=>t[2]===s.lastTopic);
 if(topic?.[2]==='witness')return ['Testimone',c.witness||'Nessun testimone disponibile.',c.witness?'witness':null];
 if(s.state.pz?.cosc==='incosciente')return ['Osservazione','Nessuna risposta.'];
 if(!topic)return ['Colloquio','Può riformulare la domanda?'];
 const key=topic[2];s.lastTopic=key;
 const reply=c[key]||(key==='allergy'&&c.id==='inversione-elettrodi'?'Non conosco allergie.':unknown);
 // Si ripete il fatto completo anche nelle domande negative, senza «sì/no» ambigui.
 return [topic[0],reply,reply===unknown?null:key];
}
const api={build,profiles,topics,answer,after};
if(typeof module!=='undefined')module.exports=api;else root.VisitaStorie=api;
})(globalThis);
