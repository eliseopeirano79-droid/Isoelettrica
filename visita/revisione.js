/* Chiamato dal debrief, mai dalla scena di acquisizione. */
(function(root){
'use strict';
const E=root.VisitaECG;
function reason(r){
 const m=r.map.map(q=>q.i),what=[];
 if(m[0]===1&&m[1]===0&&m[3]===3){
  what.push('I = LA − RA. Invertendo i due ingressi cambia il segno di I. II e III si scambiano, come aVR e aVL. La media degli arti e aVF si conservano. A parità di contatto, le precordiali non cambiano per questo scambio.');
 }else if([0,1,3].some(k=>m[k]!==k)){
  what.push('Ogni derivazione degli arti è una differenza di potenziale. Le precordiali usano come riferimento la media di RA, LA e LL, modificata se un ingresso attivo passa al torace.');
 }
 if(m[4]===5&&m[5]===4)what.push('V1 e V2 usano lo stesso riferimento. Scambiando i cavi si inverte il loro ordine nella progressione di R, senza cambiare di per sé le derivazioni degli arti.');
 else if(m.slice(4).some((n,i)=>n>=4&&n!==i+4))what.push('Ogni ingresso precordiale legge il segnale della sede collegata. Controlla la continuità fra le derivazioni vicine.');
 if(r.map.some(x=>x.type==='alta'))what.push('Da un livello più craniale cambia la proiezione dell’attività cardiaca. L’attenuazione mostrata è una variante illustrativa del motore. Riconta gli spazi a partire dall’angolo sternale.');
 if(r.technical)what.push('Il circuito richiede contatto elettrico. La traccia instabile può imitare variazioni di morfologia. Un canale assente non documenta assenza di attività cardiaca.');
 if(m[2]!==2)what.push('Il neutro RL non è un quarto ingresso attivo. Il simulatore sospende la lettura perché non dispone di una misura del modo comune.');
 if(r.limit)what.push('Sede o collegamento fuori modello. I segnali delle dodici derivazioni standard non identificano univocamente il potenziale in quel punto.');
 if(Object.values(r.art).some(Boolean))what.push('Verifica l’adesione, rilassa la muscolatura e controlla le interferenze prima di attribuire le oscillazioni al ritmo.');
 return what.map(t=>'<p>'+t+'</p>').join('');
}
function diagram(r,s){
 const labels=r.aha?E.sites:E.iec;
 const rings=E.centres.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="22" stroke="#61ddc7" fill="none" stroke-width="5"/><text x="${x}" y="${y-32}">${labels[i]}</text>`).join('');
 const actual=r.pads.map(p=>{
  const [x,y]=E.centres[p.wire]||[p.x,p.y];
  return `<path d="M${p.x} ${p.y}L${x} ${y}" stroke="#ffb346" stroke-width="4" stroke-dasharray="8 5"/>
   <circle cx="${p.x}" cy="${p.y}" r="16" fill="#ffb346"/><text x="${p.x}" y="${p.y+6}" fill="#192732">${labels[p.wire]||'–'}</text>`;
 }).join('');
 const base=root.VisitaMappa.anatomy({skin:s.skin,ribs:true}).replaceAll(/vs(Skin|Body|Glow|Cloth)/g,'vs'+r.label+'$1');
 return `<figure class="vs-reperes"><svg viewBox="0 0 1000 680" role="img" aria-label="Riferimenti e montaggio registrato sul foglio ${r.label}">${base}
 <g fill="#eafff8" text-anchor="middle" font-family="system-ui" font-size="18" font-weight="700">${rings}${actual}</g></svg>
 <figcaption>Anelli verdi · riferimenti. Dischi arancio · posizione e sigla del cavo sul foglio ${r.label}.</figcaption></figure>`;
}
root.VisitaRevisione={reason,diagram};
})(globalThis);
