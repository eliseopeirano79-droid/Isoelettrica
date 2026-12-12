/* Sviluppo del torace. Nessuna inferenza tecnica nel disegno o nell'hit test. */
(function(root){
'use strict';
const E=root.VisitaECG;
function anatomy(s,back=false){
 const clr=s.skin||'#bb8161';
 const ribs=Array.from({length:7},(_,i)=>{
  const y=101+64*i;
  return `<path d="M470 ${y} Q314 ${y-58} 232 ${y+50} M510 ${y} Q666 ${y-58} 748 ${y+50}"/>
   <text font-size="16" stroke="none" fill="#60463e" x="380" y="${y-23}">${i+1}</text>`;
 }).join('');
 const limb=(tx,flip,label)=>`<g transform="translate(${tx},0)">
  <rect x="-78" y="45" width="156" height="594" rx="26" fill="#112433" stroke="#395263"/>
  <g fill="url(#vsSkin)" transform="scale(${flip},1)">
   <path d="M-50 113 Q-54 182 -29 264 L-36 289 Q-44 305 -25 304 L-18 291 L-13 324 Q-9 339 -3 324 L-2 302 L3 332 Q9 337 13 325 L13 301 L19 325 Q26 330 27 310 L26 295 Q39 325 40 295 L30 261 Q47 158 45 113Z"/>
   <path d="M-51 423 Q-51 494 -25 562 L-46 595 Q-52 618 -17 616 L23 615 Q39 612 28 563 Q51 478 48 423Z"/>
  </g>
  <g fill="#e1edee" font-size="18" text-anchor="middle" font-weight="600"><text y="81">${label}</text><text y="395">Gamba</text></g></g>`;
 return `<defs>
 <linearGradient id="vsSkin"><stop stop-color="#714d40"/><stop offset=".18" stop-color="${clr}"/><stop offset=".52" stop-color="${clr}"/><stop offset=".84" stop-color="${clr}"/><stop offset="1" stop-color="#704635"/></linearGradient>
 <radialGradient id="vsGlow"><stop stop-color="#ffebce" stop-opacity=".38"/><stop offset="1" stop-color="#ffebce" stop-opacity="0"/></radialGradient>
 <linearGradient id="vsCloth" x2="0.4" y2="1"><stop stop-color="#77bfc5"/><stop offset="1" stop-color="#265160"/></linearGradient></defs>
 <g font-family="system-ui,sans-serif">
 ${limb(94,1,back?'Sinistra':'Destra')}${limb(906,-1,back?'Destra':'Sinistra')}
 <path id="vsBody" d="M416 -8 Q430 48 345 58 C252 67 178 79 207 218 L227 292 Q235 368 218 436 L244 575 L736 575 L762 436 Q745 368 753 292 L773 218 C802 79 728 67 635 58 Q550 48 564 -8Z" fill="url(#vsSkin)"/>
 <use href="#vsBody" fill="url(#vsGlow)" opacity=".32"/>
 <ellipse cx="474" cy="214" rx="248" ry="298" fill="url(#vsGlow)"/>
 <path d="M231 453 Q452 496 751 453 L784 650 Q490 711 196 650Z" fill="url(#vsCloth)"/>
 <path d="M231 467 Q452 510 751 467" fill="none" stroke="#add6d7" stroke-width="3"/>
 ${back?'<path d="M490 60V449 M280 153L384 332L408 176Z M700 153L596 332L572 176Z" fill="none" stroke="#684537" stroke-opacity=".4" stroke-width="7"/>':
 `<g fill="none" stroke="#553425" stroke-opacity=".31" stroke-linecap="round">
 <path d="M265 99 Q327 70 447 124 L473 114 M715 99 Q653 70 533 124 L507 114" stroke-width="9"/>
 <path d="M490 130V392" stroke-width="3"/>
 <path d="M416 12L461 93 M564 12L519 93" stroke-width="5"/></g>
 ${s.ribs?`<g fill="none" stroke="#fff1d2" stroke-opacity=".61" stroke-width="12" stroke-linecap="round">${ribs}<path d="M490 114V407" stroke-width="31"/><path d="M468 160H512" stroke="#826455" stroke-width="4"/></g>
 <path d="M610 100V455 M687 138V453 M756 238V443" stroke="#5b3e31" stroke-width="2" stroke-dasharray="6 6" fill="none"/>`:''}`}
 <text x="490" y="577" fill="#e2f4f4" letter-spacing="3" font-size="19" text-anchor="middle">${back?'DORSO':'TORACE'} · ${s.ribs&&!back?'REPERI STIMATI':'MAPPA DI SUPERFICIE'}</text>
 <text x="490" y="611" fill="#e2f4f4" font-size="18" text-anchor="middle">Lati del paziente</text>
 </g>`;
}
function mount(svg,s,change,mode='ecg'){
 const labels=s.aha?E.sites:E.iec,colors=E.colors[+!!s.aha];
 const isECG=mode==='ecg',extra=mode==='extra',pads=isECG?s.pads:extra?s.extra.pads:[];
 const back=extra&&s.extra.kind==='posteriori';
 const point=e=>{
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return {x:Math.round(p.x),y:Math.round(p.y),pen:e.pointerType==='pen'};
 };
 const near=p=>pads.map((q,i)=>({i,d:Math.hypot(p.x-q.x,p.y-q.y)})).sort((a,b)=>a.d-b.d)[0];
 function paint(){
  let marks='';
  pads.forEach((p,i)=>{
   const w=p.wire,sel=s.sel===i||s.wire!=null&&w===s.wire,fill=w==null?'#e7ebed':colors[w];
   if(sel&&w!=null)marks=`<path d="M${p.x} ${p.y} Q${p.x} 640 500 672" fill="none" stroke="${fill}" stroke-width="5"/>`+marks;
   marks+=`<g transform="translate(${p.x} ${p.y})"><circle r="23" fill="#f3f6f7" stroke="${sel?'#60d7ff':'#244254'}" stroke-width="${sel?5:2}"/>
    <circle r="18" fill="${fill}"/><text y="6" text-anchor="middle" fill="${['#141926','#171e2b','#111725','#438fd9','#a77552'].includes(fill)?'white':'#10202d'}" font-size="${extra?14:17}" font-weight="700">${extra?s.extra.names[i]:w==null?i+1:labels[w]}</text></g>`;
  });
  if(!extra&&!isECG&&s.tip)marks=`<g transform="translate(${s.tip.x},${s.tip.y})"><circle r="25" fill="#243f52" stroke="white" stroke-width="3"/><circle r="16" fill="#91bacb"/><path d="M0 0 Q20 126 80 255" stroke="#163142" fill="none" stroke-width="8"/></g>`;
  if(mode==='probe'&&s.tip)marks='<g transform="translate('+s.tip.x+','+s.tip.y+') rotate(-20)"><rect x="-18" y="-62" width="36" height="67" rx="12" fill="#e1edee" stroke="#18415b" stroke-width="4"/><rect x="-16" y="-7" width="32" height="10" rx="3" fill="#374c62"/><circle cx="-10" cy="-19" r="5" fill="#16a8dc"/></g>';
  svg.innerHTML=anatomy(s,back)+marks+`<circle id="vsCursor" r="13" cx="${s.cursor?.x??490}" cy="${s.cursor?.y??280}" fill="none" stroke="white" stroke-width="2" opacity="${s.cursor?1:0}"/>`;
 }
 let drag=null;
 function apply(p,i,move=false){
  if(p.y<0||p.y>646||p.x<0||p.x>1000)return;
  if(!isECG&&!extra){s.tip=p;paint();change('punta',move);return;}
  if(extra){
   if(i!=null)Object.assign(pads[i],p);else if(pads.length<s.extra.names.length)pads.push(p);
  }else if(s.wire!=null){
   if(i==null)return;
   E.connect(pads,i,s.wire);
   s.wire=null;s.sel=i;
  }else if(i!=null){
   if(move)Object.assign(pads[i],p);s.sel=i;
  }else if(s.move&&pads[s.sel]){
   Object.assign(pads[s.sel],p);s.move=false;
  }else if(pads.length<10){
   s.sel=pads.length;pads.push({...p,wire:null,contact:s.contact||'ok'});
  }
  paint();change('montaggio',move);
 }
 svg.onpointerdown=e=>{
  const p=point(e),q=near(p);
  drag={id:e.pointerId,i:q?.d<31?q.i:null,p};svg.setPointerCapture(e.pointerId);
 };
 svg.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const p=point(e);
  if(Math.hypot(p.x-drag.p.x,p.y-drag.p.y)>6)drag.moved=true;
  if(drag.moved&&s.wire==null&&(drag.i!=null||(!isECG&&!extra)))apply(p,drag.i,true);
 };
 svg.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return;
  const d=drag;drag=null;apply(point(e),d.i,!!d.moved&&d.i!=null);
  if(d.moved)change('rilascio');
 };
 svg.onpointercancel=()=>{drag=null;};
 svg.onkeydown=e=>{
  const c=s.cursor||{x:490,y:280},d=e.shiftKey?20:5;
  if(e.key.startsWith('Arrow')){
   e.preventDefault();c.x=Math.min(980,Math.max(20,c.x+({'ArrowRight':d,'ArrowLeft':-d}[e.key]||0)));
   c.y=Math.min(635,Math.max(20,c.y+({'ArrowDown':d,'ArrowUp':-d}[e.key]||0)));s.cursor=c;paint();
  }else if(e.key==='Enter'){const q=near(c);apply({...c},q?.d<24?q.i:null);}
 };
 paint();
 return {paint,place(p){const q=near(p);apply(p,q?.d<31?q.i:null);},drop(e,w){
  const q=near(point(e));if(q?.d<38){s.wire=w;apply(point(e),q.i);}
 }};
}
root.VisitaMappa={mount,anatomy};
})(window);
