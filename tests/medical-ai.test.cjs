const test=require('node:test');
const assert=require('node:assert/strict');
const {app}=require('./harness.cjs');
const {read}=require('../medical-ai/ecg-measures.js');
const {Stream}=require('../engine.js');
const {SCENARIOS}=require('../data.js');
const modules=Promise.all(['context','tutor','actions','knowledge','runtime'].map(name=>import('../medical-ai/'+name+'.mjs')));

test('Il tutor e il monitor usano gli stessi eventi, senza avanzare la traccia',async t=>{
  const [ctx]=await modules, h=app();t.after(h.close);
  const a=h.A;a.mon.t=8500;a.stream.ensure(a.mon.t);
  const s=ctx.snapshot(h.w,'ecg','frequenza');
  const expected=read(a.stream,a.mon.t);
  assert.equal(s.strumenti.ecg.intervalli.qrs.valore,Math.round(expected.qrs*1000)/1000);
  assert.equal(s.strumenti.ecg.intervalli.qtcB.origine,'calcolato');
  assert.equal(s.strumenti.ecg.intervalli.rr.unita,'ms');assert.equal(a.mon.t,8500);
  a.loadScenario('fa',false);assert.notEqual(ctx.snapshot(h.w,'ecg').sessione,s.sessione);
});

test('PR e QT indisponibili su campionato, continuo e battiti insufficienti',async()=>{
  const [ctx]=await modules;
  const sampled=ctx.intervals(read({cfg:{mode:'sampled'},battiti:[100,1000,1900]},3000));
  assert.equal(sampled.rr.valore,900);assert.equal(sampled.hr.origine,'calcolato');
  for(const name of ['qrs','pr','qt','qtcF'])assert.equal(sampled[name].origine,'mancante');
  assert.equal(read({cfg:{mode:'continuous'}},4000).state,'continuo');
  assert.equal(read(new Stream(SCENARIOS[0].build({}),42),0).state,'attesa');
});

test('La lettura rifiuta strumenti sconosciuti e mantiene distinti i laboratori',async t=>{
  const [ctx]=await modules,h=app();t.after(h.close);
  const req={nome:'leggi_simulazione',versione:1,modalita:'clinico',domanda:'Collega ECG ed eco alle pressioni'};
  const s=ctx.readClinicalTool(h.w,req);
  assert.ok(s.note.some(x=>x.includes('proprio scenario')));assert.ok(!s.strumenti.eco);
  assert.equal(s.strumenti.emodinamica.gittataCardiaca.origine,'mancante');
  for(const edit of [{nome:'cambia_sonda'},{versione:2},{domanda:[]},{modalita:'assente'}])
    assert.throws(()=>ctx.readClinicalTool(h.w,{...req,...edit}));
});

test('Fuori asse si conservano bersaglio, assi e guida senza inventare la vista',async()=>{
  const [ctx]=await modules;
  const w={ISO_APP:{contestoTutor:()=>({view:'eco'})},ISO_ECO:{contestoTutor:()=>({
    pronto:true,idQuadro:'normale',vistaBersaglio:'a4c',nomeBersaglio:'Apicale quattro camere',allineata:false,
    guida:'Ruota in senso orario',struttureVisibili:[],angoliGradi:{rotazione:28},piano:{marker:[1,0,0]},
    simpson:{vtdMl:null,vtsMl:null,fePercento:null}
  })}};
  const s=ctx.snapshot(w,'eco');assert.equal(s.strumenti.eco.proiezioneOttenuta.origine,'mancante');
  assert.deepEqual(s.strumenti.eco.piano.valore.marker,[1,0,0]);assert.match(ctx.validateContext(s).join(' '),/bersaglio/);
});

test('Dieci modalità, quiz senza soluzione e cronologia limitata al caso',async t=>{
  const [ctx,{MODES,messagesFor}]=await modules,h=app();t.after(h.close);
  assert.equal(Object.keys(MODES).length,10);h.A.showView('quiz');
  const s=ctx.snapshot(h.w,'esame');
  assert.equal(s.strumenti.quiz.intervalli,null);assert.ok(!s.strumenti.quiz.soluzione);
  const m=messagesFor('esame','Interrogami',s,[],[{mode:'esame',session:'altro',question:'privata',answer:'segreta'}]);
  assert.match(m[0].content,/senza dare la soluzione/);assert.ok(!JSON.stringify(m).includes(s.sessione));
  assert.ok(!JSON.stringify(m).includes('segreta'));
});

test('Il caso generato usa dati del quiz esistente e una sola ground truth',async t=>{
  const [ctx]=await modules,h=app();t.after(h.close);
  const item=ctx.caseExercise(h.w);
  assert.ok(SCENARIOS.some(s=>s.name===item.scenario && s.quiz));
  assert.match(item.origine,/quiz/);assert.ok(item.meccanismo);
});

test('Una proposta cambia la derivazione solo su conferma e consente annullamento',async t=>{
  const [, ,{actionsFor}]=await modules,h=app();t.after(h.close);
  h.A.loadScenario('stenosi-aortica',false);
  const old=h.w.ISO_APP.contestoTutor().derivazione;
  const action=actionsFor(h.w)[0];assert.ok(action);
  assert.equal(h.w.ISO_APP.contestoTutor().derivazione,old);
  const undo=action.apply();assert.equal(h.w.ISO_APP.contestoTutor().derivazione,action.code.slice(4));
  undo();assert.equal(h.w.ISO_APP.contestoTutor().derivazione,old);
  h.A.showView('theory');assert.throws(()=>action.apply(),/cambiato/);
});

test('La consultazione verifica il frammento letterale e l’identità della fonte',async()=>{
  const [,,,{passages,groundedAnswer}]=await modules;
  const rows=await passages(new File(['# Fisiologia\nLa valvola si apre in sistole.\n# Metodi\nMisure ripetute.'],'lezione.md'));
  assert.equal(rows[1].loc,'Metodi · §1');
  const hits=[{...rows[0],tag:'F1'}];
  const point={testo:'Apertura sistolica.',fonte:'F1',citazione:'si apre in sistole'};
  const format=p=>JSON.stringify({punti:[p]});
  assert.match(groundedAnswer(format(point),hits),/F1/);
  assert.throws(()=>groundedAnswer(format({...point,fonte:'F2'}),hits));
  assert.throws(()=>groundedAnswer(format({...point,citazione:'parole mai presenti'}),hits));
  assert.throws(()=>groundedAnswer('testo senza riscontri',hits));
});

test('Il client locale accetta SSE frammentati e segnala uno stream incompleto',async()=>{
  const [,,,,{readCompletion,localHost}]=await modules, enc=new TextEncoder();
  const stream=chunks=>new ReadableStream({start(c){for(const s of chunks)c.enqueue(enc.encode(s));c.close();}});
  async function collect(input){let out='';for await(const s of readCompletion(input))out+=s;return out;}
  const pieces=['data: {"choices":[{"delta":','{"content":"ECG"}}]}\r\n\n','data: [DO','NE]\n'];
  assert.equal(await collect(stream(pieces)),'ECG');
  await assert.rejects(collect(stream(pieces.slice(0,2))),/interrotta/);
  assert.equal(localHost('127.0.0.1'),'dispositivo');assert.equal(localHost('192.168.1.9'),'rete locale');
  for(const h of ['example.com','8.8.8.8','172.32.0.2'])assert.equal(localHost(h),null);
});

test('Il motore cancella la bozza non verificata e registra solo una risposta completata',async t=>{
  const [,{MedicalAIEngine}]=await modules,h=app();t.after(h.close);
  const rows=[],history={history:async()=>[],add:async r=>rows.push(r)};
  const text='Lo spazio tra due eventi è misurabile.';
  const engine=new MedicalAIEngine(h.w,{search:async()=>[{tag:'F1',title:'Mio PDF',loc:'p. 3',doc:'d',revision:'r',index:0,text}]},history);
  const opts={mode:'fonti',question:'Cosa misuro?',tokens:256,signal:new AbortController().signal,onText:()=>assert.fail('citazione mostrata prima della verifica')};
  const runtime=answer=>({generate:async(_m,{onText})=>{onText(answer);return 'modello fixture';}});
  await assert.rejects(engine.ask({...opts,runtime:runtime('errato')}));assert.equal(rows.length,0);
  const res=await engine.ask({...opts,runtime:runtime(JSON.stringify({punti:[{testo:'Intervallo temporale',fonte:'F1',citazione:'due eventi è misurabile'}]}))});
  assert.equal(res.refs[0].loc,'p. 3');assert.equal(rows.length,1);
});

test('La portata volumetrica usa contorni dello stesso caso e resta distinta dalla portata efficace',async()=>{
  const [ctx]=await modules;
  const w={ISO_APP:{contestoTutor:()=>({view:'eco'})},ISO_ECO:{contestoTutor:()=>({
    pronto:true,idQuadro:'normale',frequenza:70,simpson:{vtdMl:130,vtsMl:60},lesione:{nome:'Insufficienza mitralica'}
  })}};
  const s=ctx.snapshot(w,'eco','emodinamica');
  assert.equal(s.strumenti.eco.portataVolumetricaTotaleVS.valore,4.9);
  assert.equal(s.strumenti.emodinamica.gittataCardiaca.origine,'mancante');
});

test('Le schede trasversali provengono dal catalogo di ogni scenario ECG',async t=>{
  const [ctx]=await modules, h=app();t.after(h.close);
  for(const sc of SCENARIOS){
    const raw={view:'trace',id:sc.id,nome:sc.name,scheda:sc.card};
    const s=ctx.snapshot({ISO_APP:{contestoTutor:()=>raw},ISO_DATA:h.w.ISO_DATA},'clinico','collega i reperti');
    assert.equal(s.strumenti.correlatiDidattici.origine,'didattico');assert.ok(s.strumenti.correlatiDidattici.valore.meccanismo,sc.id);
  }
  const first=ctx.caseExercise(h.w);
  assert.strictEqual(first,ctx.caseExercise(h.w));ctx.resetExercise(h.w);
  assert.notStrictEqual(first,ctx.caseExercise(h.w));
});

test('Le misure citate dal tutor usano i valori del simulatore e la loro unità',async()=>{
  const [,{verifiedMeasures}]=await modules;
  const state={strumenti:{ecg:{intervalli:{pr:{valore:160.1,unita:'ms'},qt:{origine:'mancante'}}}}};
  assert.equal(verifiedMeasures('PR [[dato:PR]], QT [[dato:QT]].',state),'PR 160 ms, QT dato non disponibile.');
  assert.throws(()=>verifiedMeasures('[[dato:inventato]]',state),/non registrata/);
});

test('Una proposta per la striscia cambia il suo selettore e ripristina la derivazione',async t=>{
  const [,,{actionsFor}]=await modules,h=app();t.after(h.close);
  h.A.loadScenario('stenosi-aortica',false);h.A.stripOn(true);
  const old=h.w.ISO_APP.contestoTutor().derivazione;
  const a=actionsFor(h.w)[0];assert.ok(a);const undo=a.apply();
  assert.notEqual(h.w.ISO_APP.contestoTutor().derivazione,old);
  undo();assert.equal(h.w.ISO_APP.contestoTutor().derivazione,old);
});
