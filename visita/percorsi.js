/* Percorsi di esercitazione. Gli esiti sono riferimenti agli stati originali.
   I tempi di attesa riguardano il gioco e non indicano obiettivi clinici. */
(function(root){
'use strict';
const specs={
 'inversione-elettrodi':{priority:['scheduled'],target:/sinusal|normale|nei limiti|fisiologic/,focus:'tecnica e calibrazione'},
 'stemi-inferiore-vd':{priority:['urgent'],target:/inferior|infarto|stemi|coronar/,focus:'derivazioni inferiori, perfusione e destre',paths:{coronarie:'riperfusa',nitrato:'crollo'}},
 'stemi-posteriore':{priority:['urgent'],target:/posterior|infarto|stemi|coronar/,focus:'segni reciproci e posteriori',paths:{coronarie:'riperfuso'}},
 'fa-rapida':{priority:['early','urgent'],target:/fibrill|\bfa\b/i,focus:'differenza fra frequenza elettrica e polso',paths:{frequenza:'controllata'}},
 bav3:{priority:['urgent'],target:/blocco|bav|dissocia/,focus:'testimone e indipendenza di P e QRS',paths:{stimolazione:'stimolato'}},
 tamponamento:{priority:['urgent'],target:/tampon|ostru.*pericard/,focus:'pressione, giugulari, polso ed Eco',paths:{drenaggio:'drenata'}},
 sa:{priority:['early','urgent'],target:/stenosi.*aortic/,focus:'irradiazione al collo, allineamento e Doppler'},
 im:{priority:['early','urgent'],target:/insufficienza.*mitral|rigurgito.*mitral/,focus:'punta, ascella, fase e regolazioni Color'},
 iperkaliemia:{priority:['urgent'],target:/iper(kali|potassi)/,focus:'potassio e rivalutazione elettrica',paths:{membrana:'calcio'}},
 ipokaliemia:{priority:['urgent'],target:/ipo(kali|potassi)/,focus:'perdite e intervalli',paths:{elettroliti:'meglio'}},
 embolia:{priority:['urgent'],target:/emboli|\btep\b/,focus:'instabilità e fattori di rischio',paths:{polmonare:'meglio'}},
 'pea-ipovolemia':{priority:['urgent'],target:/pea|senza polso|arresto/,focus:'coscienza, respiro, circolo',paths:{compressioni:'rcp'}},
 pericardite:{priority:['early','urgent'],target:/pericard/,focus:'dolore posizionale e valutazione delle alternative',paths:{followup:'meglio'}},
 'stemi-anteriore':{priority:['urgent'],target:/anterior|infarto|stemi|coronar/,focus:'territorio anteriore e andamento del dolore',paths:{coronarie:'riperfuso'}},
 'arresto-fv':{priority:['urgent'],target:/arresto|fibrillaz.*ventricol|\bfv\b/,focus:'coscienza, respiro, circolo e soccorsi',paths:{compressioni:'rcp'}},
 tpsv:{priority:['early','urgent'],target:/sopraventricol|tpsv|rientro/,focus:'inizio brusco, regolarità, QRS e stabilità',paths:{ritmo:'sinusale'}},
 'fa-preeccitata':{priority:['urgent'],target:/preeccit|pre.eccit|accessoria|wpw/,focus:'irregolarità e larghezza variabile del QRS',paths:{ritmo:'delta'}},
 'tv-polso':{priority:['urgent'],target:/tachicard.*ventricol|\btv\b/,focus:'complessi larghi e segni di compromissione',paths:{ritmo:'sinusale'}},
 torsione:{priority:['urgent'],target:/torsion|qt.*lung|polimorf/,focus:'intervallo QT, perdite e farmaci',paths:{cause:'stabile'}},
 flutter:{priority:['early','urgent'],target:/flutter/,focus:'attività atriale e rapporto di conduzione',paths:{frequenza:'rallentato',ritmo:'sinusale'}},
 wellens:{priority:['urgent'],target:/wellens|ischemi|coronar/,focus:'descrivi le T e confronta dolore presente e pregresso',paths:{coronarie:'riperfuso'}},
 brugada:{priority:['urgent'],target:/brugada|canalopatia/,focus:'febbre e morfologia nelle precordiali destre',paths:{febbre:'sfebbrato'}},
 'nstemi-diffuso':{priority:['urgent'],target:/ischemi|nstemi|coronar/,focus:'estensione delle variazioni del tratto ST',paths:{coronarie:'trattata'}},
 'de-winter':{priority:['urgent'],target:/winter|ischemi|coronar/,focus:'punto J, T precordiali e sintomi persistenti',paths:{coronarie:'riperfuso'}},
 'mobitz-2':{priority:['urgent'],target:/blocco|mobitz|bav/,focus:'valuta gli intervalli PR e i complessi mancanti',paths:{stimolazione:'stimolato'}},
 'wenckebach-atleta':{priority:['early','scheduled'],target:/wenckebach|mobitz|blocco/,focus:'descrivi la sequenza PR e confronta il controllo',paths:{funzionale:'sforzo'}},
 'bradi-tachi':{priority:['early','urgent'],target:/bradi|paus|sinusale/,focus:'ricostruisci i sintomi al termine della tachicardia',paths:{stimolazione:'stimolata'}},
 ipotermia:{priority:['urgent'],target:/ipotermi|freddo|osborn/,focus:'temperatura, circolo e alterazioni del punto J',paths:{termico:'ecls'}},
 stabile:{priority:['early'],target:/versamento|pericard/,focus:'impatto sul riempimento'},
 parete:{priority:['early','scheduled'],target:/parete|costocondr|muscolo/,focus:'riproducibilità del dolore e alternative urgenti'},
 'ripolarizzazione-precoce':{priority:['scheduled','early'],target:/ripolariz/,focus:'anamnesi e varianti'}
};
const choices={nitrato:'Discussione di un nitrato per il dolore',coronarie:'Percorso di riperfusione coronarica',stimolazione:'Valutazione per stimolazione cardiaca',drenaggio:'Valutazione per drenaggio pericardico',frequenza:'Strategia di controllo della frequenza',compressioni:'Inizia rianimazione e allerta équipe',polmonare:'Percorso di riperfusione polmonare',elettroliti:'Correzione monitorata delle perdite',membrana:'Protezione cardiaca in iperkaliemia',sangue:'Controllo della perdita e ripristino della volemia',osserva:'Osservazione e rivalutazione',specialista:'Valutazione specialistica',ritmo:'Percorso specialistico di ripristino del ritmo',cause:'Valutazione e correzione delle cause di QT lungo',febbre:'Gestione della febbre in ambiente monitorato',termico:'Percorso specialistico di riscaldamento',supporto:'Proseguimento della rianimazione avanzata',funzionale:'Recupera controllo funzionale già eseguito',followup:'Valutazione specialistica e controllo a una settimana'};
function extend(H){
 Object.assign(H.profiles,{
  iperkaliemia:['Lidia','Formicolii e debolezza','Mi sento sempre più debole.','Da quando ho saltato la dialisi, sento formicolii.','Non mi fa male il petto.','Non ho l’elenco.','I miei reni non funzionano, faccio dialisi.','Iperkaliemia','Il gradiente del potassio contribuisce al potenziale di riposo. L’alterazione può rallentare la conduzione. Verifica potassio e tracciato separatamente. La protezione cardiaca da sola non riduce il potassio.'],
  ipokaliemia:['Bianca','Crampi alle gambe','Sento dei tuffi al cuore.','Da dieci giorni ho aumentato il diuretico. Da tre ho diarrea.','Ho crampi, non sono svenuta.','Ho aumentato da sola la compressa per urinare.','Mi seguono per scompenso cardiaco.','Ipokaliemia','Le perdite intestinali e renali alterano la ripolarizzazione. Confronta T e U con il potassio e chiedi il magnesio.'],
  embolia:['Sara','Respiro improvvisamente difficile','Non riesco… a respirare bene.','Tutto di colpo. Poi sono svenuta. Ieri sono tornata da un lungo volo.','Mi fa male il polpaccio destro. Non ho avuto febbre.','Prendo la pillola.','Sono rimasta seduta undici ore in aereo.','Embolia polmonare','Se il letto vascolare si riduce bruscamente aumenta il carico per il ventricolo destro. Verifica la stabilità. Un ECG isolato non conferma e non esclude questa causa.'],
  pericardite:['Alessio','Dolore al petto','Mi punge quando respiro.','Da ieri. Se mi piego in avanti passa un po’.','Non sono svenuto.','Non assumo una terapia fissa.','Una settimana fa avevo l’influenza.','Pericardite','L’infiammazione dei foglietti può rendere il dolore sensibile alla postura e al respiro. Integra gli altri criteri e cerca complicanze.'],
  'pea-ipovolemia':['Gino','Chiamata dal reparto','','','','','','Attività elettrica senza polso','L’attivazione elettrica può persistere senza gittata efficace. Verifica subito la persona, attiva aiuto e considera le cause reversibili.','Ha avuto feci nere. Assume un anticoagulante. Ora non risponde più.'],
  'ripolarizzazione-precoce':['Leo','Idoneità allo sport','Gioco a calcio, mi sento bene.','Sono qui per un controllo.','Mai svenimenti.','Nessuno.','Nessun caso di morte improvvisa in famiglia.','Ripolarizzazione precoce','Un punto J elevato va interpretato nel contesto. Confronta sintomi, distribuzione e morfologia.'],
  stabile:['Nadia','Affanno durante la camminata','Mi stanco quando cammino.','Da tempo, senza cambiamenti bruschi.','A riposo sto bene.','Ho dimenticato la lista.','Sono seguita in cardiologia.','Versamento senza instabilità simulata','Lo stesso spessore di liquido può accompagnarsi a pressioni diverse. L’adattamento del pericardio dipende anche dalla velocità di accumulo. Qui la pressione è conservata.'],
  parete:['Omar','Dolore al petto','Ho una fitta proprio qui.','Da ieri, dopo avere spostato un mobile.','Camminando non cambia.','Nessun farmaco abituale.','Nessun episodio simile.','Dolore della parete toracica nello scenario','La palpazione riproduce il dolore. Questo elemento sostiene un’origine di parete, ma non esclude da solo una sindrome coronarica. Anche un primo ECG normale può essere poco informativo.']
 });
}
function extraCases(catalog){
 for(const [id,sesso,eta,pa,hr] of [['stabile','F',62,'120/75',78],['parete','M',35,'125/75',76]]){
  const [name,title,opening,onset,negative,drugs,history,dx,why]=root.VisitaStorie.profiles[id];
  const initial={ecg:['normale',{hr}],pa,fr:16,spo2:98,pz:{post:'semi',polso:true,cosc:'vigile'}};
  catalog.splice(id==='stabile'?8:9,0,{id,name,title,opening,onset,negative,drugs,history,dx,why,person:{sesso,eta},initial,states:{arrivo:initial},steps:[]});
 }
}
// Il K nella configurazione dopo stabilizzazione della membrana è un
// parametro morfologico. Il laboratorio conserva il valore del prelievo.
function potassium(c,s){
 if(c.id==='iperkaliemia')return s.phase>1?5.9:7.4;
 if(c.id==='ipokaliemia'&&!s.phase)return 2.3;
 return null;
}
function confirmLab(result,value,unit){
 const m=/^([0-9]+(?:,[0-9]+)?) mmol\/L/.exec(result||'');
 return !!m&&unit==='mmol/L'&&/^\d+(?:[.,]\d+)?$/.test(value.trim())&&Number(m[1].replace(',','.'))===Number(value.trim().replace(',','.'));
}
function next(c,s,choice){
 if(c.id==='stemi-inferiore-vd'&&s.stage==='crollo'&&choice==='coronarie')return 'riperfusa';
 if(c.id==='arresto-fv'&&s.phase===1&&choice==='supporto')return 'rosc';
 if(c.id==='pea-ipovolemia'&&s.phase===1&&choice==='sangue')return 'rosc';
 if(c.id==='iperkaliemia'&&s.phase===1&&choice==='elettroliti')return 'spostato';
 if(s.phase)return null;
 return specs[c.id]?.paths?.[choice]||null;
}
function evaluate(s,c){
 const spec=specs[c.id],own=s.records.filter(r=>r.who==='Studente'),last=own.at(-1),q=s.known;
 const notes=[s.notes[2],s.notes.compare].join(' ').toLowerCase();
 const uncertainty=/incert|non esclud|da verific|non (?:è )?affidabil|non basta|da conferm|non so/.test(notes);
 const match=spec?.target.test(notes);
 const decision=s.log.map(l=>l.type).lastIndexOf('ipotesi');
 const reviewed=s.log.some((l,i)=>i>decision&&l.type==='controllo'&&l.phase===s.phase&&l.reliable!==false);
 const okEco=s.clips.some(a=>a.quality?.ok);
 const arrest=['arresto-fv','pea-ipovolemia'].includes(c.id);
 const data=arrest?q.cosc&&q.resp&&q.polso:(q.onset||q.witness)&&(q.pa||q.polso||q.negative);
 const tech=['im','sa'].includes(c.id)?okEco&&s.listens?.length:arrest?q.polso:last&&!last.repeat;
 const result=[
  ['Dati',!!data,'Raccogli l’esordio o un testimone e verifica un dato discriminante.'],
  ['Tecnica',!!tech,'Ricontrolla sedi, contatto e qualità della finestra necessaria.'],
  ['Affidabilità',!!(last&&!last.repeat&&s.records.length>1&&s.notes.compare?.trim().length>=12||uncertainty||s.listens?.some((a,i)=>s.listens.slice(0,i).some(b=>Math.hypot(a.point.x-b.point.x,a.point.y-b.point.y)>45))),'Esplicita un limite o confronta due misure.'],
  ['Interpretazione',match?'Termine compatibile · da discutere':uncertainty?'Incertezza esplicitata':null,'Collega un reperto al meccanismo e proponi una verifica.'],
  ['Priorità',spec?spec.priority.includes(s.priority)||s.help&&spec.priority.includes('urgent'):'Revisione del docente','Motiva il livello di assistenza e la tempistica.'],
  ['Rivalutazione',reviewed,'Ricontrolla dopo la decisione e confronta le misure precedenti.'],
  ['Comunicazione',!!((s.consent||c.initial.pz.cosc==='incosciente')&&s.notes[0]?.trim()&&s.notes[3]?.trim()),'Consegna problema e prossima azione con parole tue.']
 ];
 return {result,focus:spec?.focus,improve:result.filter(r=>!r[1]).slice(0,3),corrected:own.length>1&&own.some(r=>r.repeat)&&!last.repeat};
}
const api={specs,choices,next,evaluate,extend,extraCases,potassium,confirmLab};
if(typeof module!=='undefined')module.exports=api;else{root.VisitaPercorsi=api;extend(root.VisitaStorie);}
})(globalThis);
