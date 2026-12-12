"""Esporta la sequenza visiva e le pose locali in un unico documento HTML."""
import argparse
import base64
import json
from pathlib import Path

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('matrice',type=Path,help='Cartella prodotta da tools/matrice-visita.py')
parser.add_argument('uscita',type=Path)
args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
folder=root/'reports'/'visita-481'

def media(path):
    mime={'.jpg':'image/jpeg','.webp':'image/webp','.mp4':'video/mp4'}[path.suffix]
    return 'data:'+mime+';base64,'+base64.b64encode(path.read_bytes()).decode()

def embed(value):
    return json.dumps(value,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')

steps=[
 ('02-montaggio','Prima del comando Registra','Guarda il collegamento delle braccia. In questa fase la console mostra soltanto lo stato dei contatti.'),
 ('04-ab','Correzione manuale','Il foglio A conserva il primo montaggio. Sul foglio B confronta I, II, III e le aumentate. I battiti sono successivi.'),
 ('06-anomalia','Anomalia persistente','La correzione tecnica lascia i segni della condizione simulata.'),
 ('31-verticale','V1 e cambio di orientamento','Trascinamento con puntatore penna emulato in Chromium. Il cambio di orientamento conserva la sede selezionata.'),
 ('32-orizzontale','Ritorno alla proiezione orizzontale','Prova separata con tocco in WebKit. Il primo foglio resta disponibile dopo la correzione.'),
 ('25-posteriori','Derivazioni posteriori','I canali V7–V9 sono proiezioni didattiche del dipolo. Le ampiezze non hanno soglie diagnostiche.'),
 ('26-ascolto-3d','Fonendoscopio sul torace','La posizione di ascolto è stata raccolta sul modello tridimensionale con un tocco.'),
 ('27-laterale','Decubito laterale sinistro','Il punto di contatto segue il cambiamento di postura sul modello.'),
 ('09-obliqua','Primo taglio al letto','Confronta l’apice e il piano mitralico con l’immagine successiva.'),
 ('10-centrata','Dopo il movimento a ventaglio','La correzione cambia la sezione mantenendo il caso. Il colore dipende anche dalla fase del ciclo.'),
 ('22-simpson','Contorni biplani','Il collaudo usa punti di prova per verificare la modifica dei contorni. I valori ottenuti non sono un riferimento medico.'),
 ('29-sincrono','Stesso battito','Nel tratto condiviso scorre il cursore. Leggi lo scarto in millisecondi. Toni, movimento valvolare schematico e polso sono ricostruzioni.'),
 ('30-prelievi','Prelievi nel tempo','Controlla come si distinguono i prelievi precedenti dal risultato disponibile più recente.'),
 ('16-offline','Riapertura senza rete','Dopo il primo caricamento il browser ha riaperto la visita e l’ecografo anche offline.')
]
album=[[name,caption,media(folder/(key+'.webp'))] for key,name,caption in steps]
matrix=json.loads((args.matrice/'matrice.json').read_text())
assert len(matrix)==15
for i,row in enumerate(matrix):
    assert len(row['frames'])==12
    for j,f in enumerate(row['frames']):
        f['img']=media(args.matrice/f'{i:02}-{j:02}.jpg')
html="""<!doctype html><html lang="it"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Isoelettrica 48.1.1 · Al letto del paziente</title>
<style>
:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;background:#0b141d;color:#eef6fa;font:16px/1.5 system-ui,sans-serif}
main{width:min(1200px,96%);margin:auto;padding:2vw 0 36px}
header,nav,.tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
header{justify-content:space-between;border-bottom:1px solid #294251;margin-bottom:16px}
strong,small{color:#8ce5c5}h1{font-size:clamp(22px,3vw,34px);line-height:1.13;letter-spacing:-.03em;margin:8px 0 20px}
h2{font-size:21px;margin:12px 0 6px}p{margin:6px 0 12px;color:#c4d5dd;max-width:90ch}
select,button,summary,a{min-height:44px;font:inherit;color:inherit;cursor:pointer;background:#172936;border:1px solid #385464;border-radius:12px;padding:8px 14px;max-width:100%}
select{max-width:min(100%,400px);flex:auto;appearance:none;-webkit-appearance:none;padding-right:36px;color:#eef6fa;background:linear-gradient(45deg,transparent 50%,#a7ead1 50%) right 21px center/7px 7px no-repeat,linear-gradient(135deg,#a7ead1 50%,transparent 50%) right 14px center/7px 7px no-repeat}
select{background-color:#172936}
button[aria-pressed=true],button:hover{background:#a7ead1;color:#0b2623}
:focus-visible{outline:3px solid #f1c679}button:disabled{opacity:.5}
video,img{width:100%;height:auto;max-height:70vh;object-fit:contain;background:#08121b;display:block;border-radius:12px}
#shot{cursor:zoom-in}#shot.large{max-height:none;min-width:1100px;cursor:zoom-out}
#scroll{overflow:auto}figure{margin:0;min-width:0}figcaption{padding:10px 0;color:#aed5de}
section{margin:20px auto}.panel{padding:clamp(10px,2vw,22px);background:#101f2a;border-radius:20px}
nav{margin-bottom:20px}.pairs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
input[type=range]{width:100%;accent-color:#88e8c1;min-height:40px;margin:0}output{color:#9eebcf;font-variant-numeric:tabular-nums}
footer{border-top:1px solid #354554;padding:14px 0;color:#9eb6c4;font-size:14px}
@media(max-width:680px){.pairs{grid-template-columns:1fr}#reference img{max-height:22vh}select{width:100%}nav button{flex:auto;padding-inline:8px}}
</style>
<main><header><div><strong>Isoelettrica · 48.1.1</strong><h1>Al letto del paziente</h1></div><small>Prove software · 12 dicembre 2026</small></header>
<nav aria-label="Percorsi"><button data-pane="visit">Visita</button><button data-pane="patient">Pazienti</button><button data-pane="echo">15 finestre Eco</button></nav>
<section id="visit" class="panel">
<div class="tools"><button id="prev" aria-label="Immagine precedente">‹</button><select id="step" aria-label="Passaggio della visita"></select><button id="next" aria-label="Immagine successiva">›</button><button id="zoom">Ingrandisci</button></div>
<p id="info" aria-live="polite"></p><div id="scroll"><img id="shot" alt=""></div>
</section>
<section id="patient" hidden class="panel"><h2>Osserva il respiro, le palpebre e il capo</h2>
<p>Tre scene di dieci secondi, senza interfaccia. Identifica la persona in attesa, quella che fa fatica a respirare e quella incosciente.</p>
<video id="film" controls playsinline preload="none" poster="@still@" src="@video@"></video>
<div class="tools"><button id="rate">Rallenta a ½×</button></div><p>Montaggio muto con 16 istantanee per persona ai tempi del browser. La cadenza del filmato non misura la fluidità del dispositivo.</p>
<details><summary>Confronta con gli stati simulati</summary><p>Da sinistra, attesa tranquilla, difficoltà respiratoria e perdita di coscienza. I volti restano stilizzati.</p><img src="@faces@" alt="Otto profili MakeHuman nella stessa inquadratura"></details>
</section>
<section id="echo" hidden class="panel">
<div class="tools"><select id="view" aria-label="Finestra"></select><select id="pose" aria-label="Posa o fase"></select><button id="play">Scorri Color</button></div>
<div class="pairs"><figure id="reference"><figcaption>Riferimento in telediastole</figcaption><img id="ref" alt="Sezione di riferimento"></figure>
<figure><figcaption id="name"></figcaption><img id="frame" alt="Sezione ottenuta"></figure></div>
<label for="scrub">Sequenza di prova · <output id="ang"></output></label><input id="scrub" type="range" min="0" max="11" step="1">
<p>Confronta apice, camere, orientamento e ombre. Le pose oblique usano come riferimento la telesistole. In Color cambia l’inclinazione a fase fissa. Il riferimento usa il torace generico dell’atlante.</p>
<details id="test"><summary>Mostra il controllo geometrico del simulatore</summary><p id="verdict"></p><p id="hint"></p><button id="save">Esporta posa e risultato JSON</button></details>
</section>
<footer>Schermate di più visite sintetiche in Chromium e WebKit. I comandi di questa pagina rivedono acquisizioni archiviate. Per nuovi gesti apri Casi clinici → Visita interattiva nell’app. Le immagini e i criteri restano da sottoporre a revisione medica indipendente.</footer></main>
<script>
const album=@album@,matrix=@matrix@,q=id=>document.getElementById(id);
const titles={'plax':'Parasternale asse lungo','psax-ao':'Asse corto · aorta','psax-mv':'Asse corto · mitrale','psax-pm':'Asse corto · papillari','psax-ap':'Asse corto · apice','rv-in':'Afflusso destro','rv-out':'Efflusso destro','rv-focus':'Ventricolo destro','a4c':'Apicale quattro camere','a5c':'Apicale cinque camere','a2c':'Apicale due camere','a3c':'Apicale tre camere','sub':'Sottocostale','sub-vci':'Vena cava inferiore','supra':'Sovrasternale'};
const labels=['Telediastole','Telesistole','Obliqua −','Obliqua +','Color −9°','Color −6°','Color −3°','Color 0°','Color +3°','Color +6°','Color +9°','Ritorno'];
function options(id,values){values.forEach((v,i)=>q(id).add(new Option((i+1)+' · '+v,i)))}
options('step',album.map(x=>x[0]));options('view',matrix.map(x=>titles[x.view]));options('pose',labels);
let timer=0;
function stop(){clearInterval(timer);timer=0;q('play').textContent='Scorri Color'}
function pane(name){
 stop();q('film').pause();
 document.querySelectorAll('section').forEach(el=>el.hidden=el.id!==name);
 document.querySelectorAll('nav button').forEach(el=>el.setAttribute('aria-pressed',el.dataset.pane===name));
}
document.querySelectorAll('nav button').forEach(el=>el.onclick=()=>pane(el.dataset.pane));
q('rate').onclick=()=>{const v=q('film');v.playbackRate=v.playbackRate===1?.5:1;q('rate').textContent=v.playbackRate===1?'Rallenta a ½×':'Velocità normale'};
function shot(i){
 q('prev').disabled=!i;q('next').disabled=i===album.length-1;q('step').value=i;
 q('shot').src=album[i][2];q('shot').alt=album[i][0];q('info').textContent=album[i][1];
 q('scroll').scrollLeft=0;
}
q('prev').onclick=()=>shot(+q('step').value-1);q('next').onclick=()=>shot(+q('step').value+1);
q('step').onchange=e=>shot(+e.target.value);
q('zoom').onclick=q('shot').onclick=()=>q('zoom').textContent=q('shot').classList.toggle('large')?'Adatta':'Ingrandisci';
function show(i){
 q('pose').value=q('scrub').value=i;
 const row=matrix[+q('view').value],f=row.frames[i],b=f.pose.base,g=f.quality;
 const base=(i===2||i===3)?1:i>=4&&i<=10?7:0;
 q('reference').querySelector('figcaption').textContent='Riferimento · '+labels[base];
 q('ref').src=row.frames[base].img;q('frame').src=f.img;
 q('name').textContent=labels[i]+' · '+f.mode;
 q('ang').textContent='Ventaglio '+b.fan+'° · Rotazione '+b.rot+'° · Fase '+Math.round(100*f.phase)+'%';
 q('verdict').textContent=g.msg+' Reperi rilevati nel modello · '+(g.labels.join(', ')||'nessuno');
 q('hint').textContent=g.ok?'Un esito geometrico favorevole non certifica la leggibilità clinica.':g.hint;
 q('save').onclick=()=>{
  const {img,...record}=f,link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
  link.download='Isoelettrica-'+row.view+'-'+i+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
 };
}
q('view').onchange=()=>{stop();q('test').open=false;show(+q('pose').value)};
q('scrub').oninput=q('pose').onchange=e=>{stop();show(+e.target.value)};
q('play').onclick=()=>{
 if(timer){stop();return}
 let i=4;show(i);q('play').textContent='Ferma';
 timer=setInterval(()=>{show(++i);if(i===10)stop()},450);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();q('film').pause()}});
pane('visit');shot(0);show(2);
</script></html>"""
for key,data in {'album':embed(album),'matrix':embed(matrix),'faces':media(folder/'volti.webp'),
                 'still':media(folder/'persone.webp'),'video':media(folder/'persone.mp4')}.items():
    html=html.replace('@'+key+'@',data)
args.uscita.write_text(html,encoding='utf-8')
