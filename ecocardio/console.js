// Organizzazione dei comandi del Laboratorio. I controlli originali conservano eventi e stato.
(function(root) {
  'use strict';
  const steps=[
    ['Scorri sulla cute','Sliding','Sposta il punto di appoggio di almeno 1 cm. La sezione cambia perché il fascio entra nel torace da un altro punto.','presa',(p,a)=>Math.hypot(...p.o.map((v,i)=>v-a.o[i]))>=p.cm],
    ['Inclina il piano','Tilting','Lascia la punta ferma e inclina il fascio di almeno 8°. Le strutture più profonde si spostano maggiormente.','fan',(p,a)=>Math.abs(p.fan-a.fan)>=8],
    ['Bascula nel piano','Rocking','Bascula di almeno 8°. Il bersaglio scorre da un lato all’altro del settore, mantenendo lo stesso piano.','rock',(p,a)=>Math.abs(p.incl-a.incl)>=8],
    ['Ruota il marker','Rotation','Ruota di almeno 15° attorno al fascio. Cambia l’asse della sezione che attraversa il cuore.','anello',(p,a)=>Math.abs(p.rot-a.rot)>=15],
    ['Esplora a ventaglio','Fanning','Inclina di almeno 6° in un verso, poi di 6° nel verso opposto rispetto alla partenza. Confronta tre sezioni contigue.','fan',(p,a,m)=>{if(p.fan>a.fan+5)m.plus=true;if(p.fan<a.fan-5)m.minus=true;return m.plus&&m.minus;}]
  ];
  const structures=[['','Nessuna'],['VS','Ventricolo sinistro'],['VD','Ventricolo destro'],['AS','Atrio sinistro'],['AD','Atrio destro'],['Ao','Aorta ascendente'],['AP','Tronco polmonare']];
  function collega(panel,api) {
    const $=s=>panel.querySelector(s), node=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt)el.textContent=txt;return el;};
    const details=(title,cls='')=>{const d=node('details','eco-fold '+cls);d.append(node('summary','',title));return d;};
    const header=node('header','eco-header');
    header.innerHTML='<div class="eco-heading"><h2>Laboratorio Eco</h2></div><div class="eco-mode" aria-label="Modalità"><button type="button" data-mode="guida" aria-pressed="true">Guidata</button><button type="button" data-mode="avanzata" aria-pressed="false">Avanzata</button></div><button type="button" id="ecoImmersiva" aria-pressed="false" aria-label="Schermo intero" title="Schermo intero"><i aria-hidden="true"></i><span>Schermo intero</span></button>';
    panel.prepend(header);panel.dataset.mode='guida';
    if(!document.getElementById('themeBtn')){
      const doc=document.documentElement;
      let host=null;
      try{if(window.parent!==window)host=window.parent.document.documentElement;}catch{}
      if(host){
        const sync=()=>{doc.dataset.theme=host.dataset.theme || getComputedStyle(host).colorScheme;};
        sync();new MutationObserver(sync).observe(host,{attributes:true,attributeFilter:['data-theme']});
      }else{
        const media=window.matchMedia('(prefers-color-scheme: dark)');
        let choice;
        try{choice=localStorage.getItem('isoelettrica.eco.tema') || JSON.parse(localStorage.getItem('isoelettrica.v1') || '{}').theme;}catch{}
        const theme=node('button');theme.type='button';theme.id='ecoTema';
        function apply(){
          const dark=choice==='dark' || (choice!=='light' && media.matches);
          doc.dataset.theme=dark?'dark':'light';theme.textContent=dark?'Tema chiaro':'Tema scuro';
        }
        theme.onclick=()=>{choice=doc.dataset.theme==='dark'?'light':'dark';apply();try{localStorage.setItem('isoelettrica.eco.tema',choice);}catch{}};
        header.append(theme);media.addEventListener('change',apply);apply();
      }
    }
    const main=$('.eco-main'), controls=$('.eco-pannello'), side=$('.eco-3dpane');
    const bar=node('div','eco-toolbar'), view=node('select');
    view.id='ecoVistaAttiva';view.setAttribute('data-native','');view.setAttribute('aria-label','Proiezione ecocardiografica');
    for(const group of $('#ecoViste').querySelectorAll('.eco-fin')){
      const g=node('optgroup');g.label=group.querySelector('span').textContent;
      for(const b of group.querySelectorAll('button'))g.append(new Option(api.views.find(v=>v.id===b.dataset.v).nome,b.dataset.v));
      view.append(g);
    }
    view.value='a4c';view.onchange=()=>$('#ecoViste [data-v="'+view.value+'"]').click();
    const acquire=node('button','','Salva fotogramma');acquire.id='ecoScatta';
    const old=$('#ecoPausa').parentElement;
    const viewLabel=node('label','eco-view-label','Proiezione');viewLabel.append(view);
    bar.append(viewLabel,$('#ecoPausa'),$('#ecoColor'),acquire);main.insertBefore(bar,$('#ecoGuida'));
    $('#ecoColor').textContent='Color Doppler';
    const strip=node('div','eco-strip'), reset=$('#ecoZero'), map=node('button','','Cavità e pareti');
    const key=node('span','eco-map-key'), feedback=node('output','eco-save-feedback');
    map.id='ecoMateriali';map.type='button';map.setAttribute('aria-pressed','false');
    key.innerHTML='<span>Sangue</span><span>Parete e papillari</span>';key.hidden=true;
    reset.textContent='Ricentra sonda';
    strip.append($('#ecoTD'),$('#ecoTS'),map,key,reset,feedback);
    $('#ecoSchermo').after(strip);
    function showMap(on){
      map.setAttribute('aria-pressed',String(on));key.hidden=!on;
    }
    map.onclick=()=>{
      const on=map.getAttribute('aria-pressed')!=='true';
      if(on && $('#ecoColor').classList.contains('on'))$('#ecoColor').click();
      showMap(on);
    };
    $('#ecoColor').addEventListener('click',()=>showMap(false));
    acquire.onclick=()=>{
      $('#ecoAcquisisci').click();
      const count=$('#ecoAcquisizioni').children.length;
      feedback.textContent=$('#ecoAcqStato').textContent || 'Fotogramma salvato · '+count+'/4';
    };

    const guide=details('Posizione, marker e anatomia','eco-lesson');guide.open=true;
    guide.innerHTML+='<p id="ecoLandmark"></p><div class="eco-lesson-tools"><label>Segui una struttura <select id="ecoStruttura" data-native></select></label><label><input type="checkbox" id="ecoIdeale"> Confronta il piano ideale</label></div>';
    const tutorial=details('Esercita le cinque manovre','eco-lesson');
    tutorial.innerHTML+='<p id="ecoIstruzione">Esegui una manovra sul torace per passare alla successiva.</p><button id="ecoLezione">Inizia esercizio</button>';
    const machine=details('Immagine e misure'), path=details('Quadro clinico e valvulopatie','eco-case-settings');
    const layers=details('Strati e modello');layers.classList.add('eco-layers');side.querySelector('.eco-3dtop').append(layers);layers.append($('#ecoStrati'));
    const knobs=$('#ecoRot').closest('.eco-ctl');knobs.classList.add('eco-pose-knobs');
    const pos=details('Orientamento e profondità');pos.append(knobs,$('#ecoAllena'),$('#ecoPassaggio'));
    machine.append($('.eco-bmode-comandi'),$('.eco-bmode-avanzati'),old,$('#ecoPWComandi'),$('#ecoGua').closest('.eco-ctl'));
    for(const n of [...panel.querySelectorAll('.eco-quadri')])path.append(n);
    controls.prepend(guide,tutorial,pos,machine,path);
    const interpret=details('Strutture visibili e significato clinico');interpret.append($('#ecoTesto'));guide.append(interpret);$('#ecoViste').hidden=true;
    const select=$('#ecoStruttura');select.replaceChildren(...structures.map(([v,t])=>new Option(t,v)));
    select.onchange=()=>api.highlight(select.value);
    let lesson=-1, start=null, memory={}, targetView='', guided=true;
    function lessonStart() {
      const p=api.pose();if(!p)return;
      lesson=(lesson+1)%(steps.length+1);
      if(lesson===steps.length){$('#ecoIstruzione').textContent='Hai completato le cinque manovre.';$('#ecoLezione').textContent='Ricomincia';lesson=-1;return;}
      start=p;memory={};const [title,term,description,tool]=steps[lesson];
      $('#ecoIstruzione').textContent=(lesson+1)+'/5 · '+title+' ('+term+'). '+description;
      const man=$('#ecoManovra');man.value=tool;man.dispatchEvent(new Event('change'));
      $('#ecoLezione').textContent='In attesa del movimento';$('#ecoLezione').disabled=true;
    }
    $('#ecoLezione').onclick=lessonStart;
    const color=details('Regolazioni Color Doppler');color.id='ecoColorPanel';color.hidden=true;
    const opts=api.settings;
    const inputs={};
    function range(key,title,min,max,unit,target,step=1) {
      const label=node('label'),out=node('output'),input=node('input');
      label.append(node('span','',title),out,input);input.type='range';input.id='ecol-'+key;input.min=min;input.max=max;input.step=step;
      inputs[key]=()=>{input.value=opts[key];out.textContent=opts[key]+unit;};inputs[key]();
      input.oninput=()=>{opts[key]=Number(input.value);inputs[key]();refreshLegend();};target.append(label);
    }
    const legend=node('p','eco-readout'), simple=node('div','eco-settings');
    range('scale','Scala (Nyquist)',15,150,' cm/s',simple,5);range('gain','Guadagno colore',0,130,'%',simple,5);
    const adv=details('Baseline, filtro e persistenza'), row=node('div','eco-settings');
    range('baseline','Spostamento baseline',-75,75,'%',row,5);range('filter','Filtro di parete',0,25,' cm/s',row);range('persistence','Persistenza',0,90,'%',row,5);adv.append(row);
    const roi=details('Posizione e dimensioni del box'), boxInputs=node('div','eco-settings');
    for(const [key,name,lo,hi] of [['x','Centro orizzontale',0,100],['y','Centro verticale',0,100],['width','Larghezza',10,100],['height','Altezza',10,100]])range(key,name,lo,hi,'%',boxInputs);
    const edit=node('button','','Modifica il box sul settore');edit.type='button';edit.setAttribute('aria-pressed','false');
    edit.onclick=()=>{const active=edit.getAttribute('aria-pressed')!=='true';edit.setAttribute('aria-pressed',String(active));edit.textContent=active?'Termina modifica box':'Modifica il box sul settore';$('#ecoTela').classList.toggle('eco-editing',active);if(active)$('#ecoSchermo').scrollIntoView({block:'nearest'});};
    roi.append(edit,boxInputs);
    const screen=$('#ecoTela');let drag=null;
    function pointer(e){const b=screen.getBoundingClientRect();return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height];}
    screen.addEventListener('pointerdown',e=>{
      if(color.hidden || edit.getAttribute('aria-pressed')!=='true' || e.button!==0)return;
      e.stopImmediatePropagation();const [x,y]=pointer(e),b=root.EcoColor.box(opts),r=screen.getBoundingClientRect();
      const resize=Math.hypot((x-b.x-b.w)*r.width,(y-b.y-b.h)*r.height)<30;
      drag={id:e.pointerId,x,y,b,resize};screen.setPointerCapture(e.pointerId);
    },true);
    screen.addEventListener('pointermove',e=>{
      if(!drag || drag.id!==e.pointerId)return;
      const [x,y]=pointer(e),{b}=drag,clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
      let w=b.w,h=b.h,cx=b.x+w/2,cy=b.y+h/2;
      if(drag.resize){w=clamp(x-b.x,.1,1-b.x);h=clamp(y-b.y,.1,1-b.y);cx=b.x+w/2;cy=b.y+h/2;}
      else{cx=clamp(cx+x-drag.x,w/2,1-w/2);cy=clamp(cy+y-drag.y,h/2,1-h/2);}
      for(const [key,v] of Object.entries({x:cx,y:cy,width:w,height:h})){opts[key]=Math.round(v*100);inputs[key]();}
      screen.dispatchEvent(new Event('input',{bubbles:true}));
    });
    for(const evt of ['pointerup','pointercancel','lostpointercapture'])screen.addEventListener(evt,e=>{if(drag?.id===e.pointerId)drag=null;});
    function check(key,title){const label=node('label','eco-check'),input=node('input');input.type='checkbox';input.id='ecol-'+key;input.onchange=()=>{opts[key]=input.checked;refreshLegend();};label.append(input,document.createTextNode(title));return label;}
    function refreshLegend(){const {low,high}=root.EcoColor.bounds(opts);
      const direzioni=opts.invert?'Blu verso la sonda · Rosso in allontanamento':'Rosso verso la sonda · Blu in allontanamento';
      $('#ecoColor').title=direzioni;legend.textContent=direzioni+' · da '+Math.round(low*100)+' a +'+Math.round(high*100)+' cm/s · PRF equivalente '+(4*2.5e6*(opts.scale/100)/1540/1000).toFixed(1)+' kHz (2,5 MHz simulati)';}
    refreshLegend();
    const angle=node('p','eco-readout eco-lesson');angle.id='ecoAngoloFlusso';
    color.append(legend,angle,simple,check('invert','Inverti la mappa'),check('vectors','Mostra fascio e vettori di flusso'),adv,roi);
    const learn=details('Leggi il flusso','eco-lesson');
    learn.append(node('p','','Il raggio misura la velocità lungo la propria direzione. A 90° il segnale assiale si annulla. Abbassa la scala per vedere il colore cambiare segno quando la velocità supera il limite visualizzabile. Aumenta il guadagno per rendere visibili i segnali deboli.'));
    const exercise=node('button','','Osserva il rigurgito mitralico in sistole');
    exercise.onclick=()=>api.regurgitation(!api.pose()?.rigurgito);
    learn.append(exercise,node('p','','Ferma la sistole e segui il getto dalla mitrale verso l’atrio sinistro. In diastole il riempimento procede verso il ventricolo.'));color.append(learn);
    controls.prepend(color);
    const debug=details('Diagnostica geometrica');debug.id='ecoDiagnostica';
    debug.innerHTML+='<div class="eco-diag-checks"><label><input id="ecoContorni" type="checkbox"> Contorni e segmenti aperti</label><label><input id="ecoMesh" type="checkbox"> Triangoli 3D</label><label><input id="ecoMask" type="checkbox"> Tessuti esclusi dal Color</label></div><label><input type="checkbox" id="ecoAuditBordi"> Confronta bordi e incroci</label><output id="ecoDiagEsito"></output><pre id="ecoPoseInfo"></pre><button id="ecoSalvaPosa">Salva configurazione JSON</button><label class="eco-import">Riapri configurazione <input type="file" id="ecoApriPosa" accept=".json,application/json"></label><output id="ecoReplayEsito"></output>';
    controls.append(debug);$('#ecoMesh').onchange=e=>api.wire(e.target.checked);
    $('#ecoSalvaPosa').onclick=()=>{const p=api.record();if(!p)return;const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'})),a=node('a');a.href=url;a.download='isoelettrica-posa.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);};
    $('#ecoApriPosa').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>100000)throw Error();if(!api.restore(JSON.parse(await file.text())))throw Error();$('#ecoReplayEsito').textContent='Configurazione ripristinata.';}catch{$('#ecoReplayEsito').textContent='Configurazione incompatibile.';}e.target.value='';};
    let oldLabels=true,oldGhost=true;
    function toggle(id,on){const b=$(id);if(b.classList.contains('on')!==on)b.click();}
    header.querySelector('.eco-mode').onclick=e=>{
      const mode=e.target.dataset.mode;if(!mode || mode===panel.dataset.mode)return;
      guided=mode==='guida';panel.dataset.mode=mode;showMap(false);
      if(!guided){$('#ecol-vectors').checked=false;opts.vectors=false;$('#ecoMesh').checked=false;api.wire(false);lines.checked=false;mask.checked=false;$('#ecoAuditBordi').checked=false;debug.open=false;oldLabels=$('#ecoEt').classList.contains('on');oldGhost=$('[data-s="fantasma"]').classList.contains('on');}
      toggle('#ecoEt',guided&&oldLabels);toggle('[data-s="fantasma"]',guided&&oldGhost);
      api.highlight(guided?select.value:'');for(const b of header.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    };
    async function immersive(enable) {
      panel.classList.toggle('eco-immersive',enable);
      const b=$('#ecoImmersiva');b.setAttribute('aria-pressed',String(enable));b.querySelector('span').textContent=enable?'Esci':'Schermo intero';b.title=enable?'Esci da schermo intero':'Schermo intero';b.setAttribute('aria-label',b.title);
      try{if(enable && panel.requestFullscreen && !document.fullscreenElement)await panel.requestFullscreen();
        else if(!enable && document.fullscreenElement===panel)await document.exitFullscreen();}catch{/* Vista a tutta finestra su WebKit. */}
    }
    $('#ecoImmersiva').onclick=()=>immersive(!panel.classList.contains('eco-immersive'));
    document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement && panel.classList.contains('eco-immersive'))immersive(false);});
    document.addEventListener('keydown',e=>{if(e.key==='Escape' && panel.classList.contains('eco-immersive'))immersive(false);});
    const info=$('#ecoPoseInfo'), lessonButton=$('#ecoLezione'), ideals=$('#ecoIdeale'), lines=$('#ecoContorni'), mask=$('#ecoMask');
    function update(p) {
      if(targetView!==p.id){targetView=p.id;view.value=p.id;const v=api.views.find(v=>v.id===p.id);$('#ecoLandmark').textContent=v.sonda;}
      reset.hidden=p.caseMode || p.allineata;map.hidden=!guided || p.caseMode;
      $('#ecoTD').setAttribute('aria-pressed',String(p.pausa && p.fase===0));
      $('#ecoTS').setAttribute('aria-pressed',String(p.pausa && p.fase===.34));
      exercise.textContent=p.rigurgito?'Confronta il riempimento normale in diastole':'Osserva il rigurgito mitralico in sistole';
      acquire.disabled=p.caseMode || $('#ecoAcquisisci').disabled;view.disabled=p.caseMode&&!panel.classList.contains('eco-bed');exercise.disabled=p.caseMode;
      color.hidden=!p.color;if(!p.color && edit.getAttribute('aria-pressed')==='true')edit.click();$('#ecoColor').setAttribute('aria-pressed',String(p.color));
      if(lesson>=0 && guided && lessonButton.disabled && steps[lesson][4](p,start,memory)){
        lessonButton.disabled=false;lessonButton.textContent=lesson===steps.length-1?'Concludi':'Manovra successiva';
      }
      if(debug.open){const fmt=v=>v.map(x=>x.toFixed(3)).join(', ');info.textContent='Origine '+fmt(p.o)+'\nNormale '+fmt(p.n)+'\nRotazione '+p.rot+'° · Ventaglio '+p.fan+'° · Bascula '+p.incl+'°\n'+p.loops+' componenti · '+p.open+' contorni aperti (inclusi osti e giunzioni)';}
    }
    return {update,materiali:()=>guided && !key.hidden && !map.hidden,colorPanel:color,inputs,refreshLegend,ideal:()=>guided&&ideals.checked,audit:()=>debug.open&&$('#ecoAuditBordi').checked,contours:()=>debug.open&&lines.checked,mask:()=>debug.open&&mask.checked,highlight:()=>guided?select.value:''};
  }
  root.EcoConsole={collega};
})(globalThis);
