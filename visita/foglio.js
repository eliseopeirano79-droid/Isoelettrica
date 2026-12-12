(function(root){
'use strict';
const E=root.VisitaECG;
function draw(canvas,rec,cfg,overlay){
 const {speed,gain,zoom,marks}=cfg, width=20+10*speed,h=132;
 const scale=Math.min(8,4000/width);
 canvas.width=Math.round(width*scale);canvas.height=Math.round(h*scale);
 canvas.style.width=zoom*speed/25*100+'%';
 const c=canvas.getContext('2d');c.scale(scale,scale);
 c.fillStyle='#fffcf8';c.fillRect(0,0,width,h);
 function line(x,y,a,b,col,l){c.strokeStyle=col;c.lineWidth=l;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();}
 for(let i=0;i<width;i++)line(i,0,i,h,i%5?'#f4d9d4':'#e0aba3',i%5?.1:.18);
 for(let i=0;i<h;i++)line(0,i,width,i,i%5?'#f4d9d4':'#e0aba3',i%5?.1:.18);
 c.fillStyle='#324650';c.font='bold 3.25px system-ui';
 c.fillText('ISO   /   '+rec.label+'     '+speed+' mm/s     '+gain+' mm/mV      500 Hz     •     10 s simultanei'+'     •     colonne successive da 2,5 s',4,5);
 for(let i=0;i<4;i++){
  const y=24+30*i;
  c.lineWidth=.32;c.strokeStyle='#263a42';c.beginPath();c.moveTo(2,y);c.lineTo(4,y);c.lineTo(4,y-gain);c.lineTo(4+.2*speed,y-gain);c.lineTo(4+.2*speed,y);c.lineTo(15,y);c.stroke();
 }
 function segment(k,start,n,row,series,ink,primary){
  const y=24+row*30,x=16+speed*start,a=series[k];
  if(primary){
   c.fillStyle=ink;c.font='bold 3.6px system-ui';c.fillText((rec.labels||E.names)[k],x+1,y-10);
   if(!a){c.font='3.1px system-ui';c.fillText('Non disponibile',x+2,y);}
   line(x,y-6,x,y+6,'#8a6e65',.22);
  }
  if(!a)return;
  c.strokeStyle=ink;c.lineJoin='round';c.lineWidth=.3;c.beginPath();
  for(let j=start*E.fs;j<(start+n)*E.fs;j++)c.lineTo(16+speed*j/E.fs,y-a[j]*gain);
  c.stroke();
 }
 const plot=(s,col,first)=>{
  for(let k=0;k<12;k++)segment(k,Math.floor(k/3)*2.5,2.5,k%3,s,col,first);
  segment(cfg.long,0,10,3,s,col,first);
 };
 if(overlay) plot(overlay.leads,'#ce6959',false);plot(rec.leads,'#102937',true);
 for(const [x,y] of marks){
  line(x,7,x,131,'#1a7798',.36);line(0,y,width,y,'#1a7798',.26);
  c.beginPath();c.arc(x,y,1,0,Math.PI*2);c.fill();
 }
}
function sheets(host,records,download){
 const cfg={speed:25,gain:10,zoom:1,marks:[],long:1};
 const all=records.slice(),last=records.length-1;
 let a=Math.max(0,last-1),b=last,pair=last>0,over=false;
 if(all[b].labels)cfg.long=all[b].labels.findIndex((l,k)=>l!==E.names[k]);
 const sel=(key,values,v)=>`<select data-native aria-label="${key}" data-field="${key}">${values.map(([k,t])=>`<option value="${k}" ${v===k?'selected':''}>${t}</option>`).join('')}</select>`;
 function display(){
  const opts=all.map((t,i)=>[i,t.label]);
  const comparable=JSON.stringify(all[a].labels||E.names)===JSON.stringify(all[b].labels||E.names);
  if(!comparable)over=false;
  host.innerHTML=`<div class="vs-row vs-tools">${sel('Primo foglio',opts,a)}
  ${last?`<button data-sheet="pair">${pair?'Solo primo':'Affianca'}</button>${pair?sel('Secondo foglio',opts,b)+(comparable?'<button data-sheet="over">'+(over?'Separa':'Sovrapponi')+'</button>':''):''}`:''}
  ${sel('Velocità',[[25,'25 mm/s'],[50,'50 mm/s']],cfg.speed)}
  ${sel('Guadagno',[5,10,20].map(v=>[v,v+' mm/mV']),cfg.gain)}
  ${sel('Zoom',[1,1.5,2,3,4].map(v=>[v,v+'×']),cfg.zoom)}
  ${sel('Striscia lunga',E.names.map((n,i)=>[i,'Lunga '+[...new Set((pair?[a,b]:[a]).map(k=>all[k].labels?.[i]||n))].join(' / ')]),cfg.long)}
  <button data-sheet="clear">Azzera compasso</button><button data-sheet="png">Salva PNG</button></div>
  <div class="vs-meas" role="status"></div>
  <div class="vs-papers">${(pair&&!over?[a,b]:[a]).map((idx,i)=>`<div><div class="vs-headpaper">${all[idx].label} · ${all[idx].who} · ${all[idx].time}${over&&pair?' / '+all[b].label+' in corallo':''}</div>
  <div class="vs-scroll"><canvas aria-label="Foglio ${i+1}, tocca due punti per misurare"></canvas></div></div>`).join('')}</div>`;
  const panels=[...host.querySelectorAll('.vs-scroll')];
  function redraw(){
   panels.forEach((p,i)=>draw(p.firstChild,all[i?b:a],cfg,pair&&over?all[b]:null));
   const [q,r]=cfg.marks;
   host.querySelector('.vs-meas').textContent=r?'Δt '+Math.round(Math.abs(q[0]-r[0])*1000/cfg.speed)+' ms   ·   ΔV '+(Math.abs(q[1]-r[1])/cfg.gain).toFixed(2)+' mV nella stessa riga':q?'Tocca il secondo punto.':'Compasso · tocca due punti nella stessa riga. Scorri per esplorare i due fogli.';
  }
  redraw();
  for(const p of panels){
   p.onscroll=()=>{for(const other of panels)if(other!==p){other.scrollLeft=p.scrollLeft;other.scrollTop=p.scrollTop;}};
   p.firstChild.onclick=e=>{
    const rect=e.currentTarget.getBoundingClientRect();
    if(cfg.marks.length===2)cfg.marks=[];
    cfg.marks.push([(e.clientX-rect.left)/rect.width*(20+cfg.speed*10),(e.clientY-rect.top)/rect.height*132]);redraw();
   };
  }
  host.querySelectorAll('select').forEach(el=>el.onchange=()=>{
   const v=+el.value;
   switch(el.dataset.field){
    case 'Primo foglio':a=v;break;
    case 'Secondo foglio':b=v;break;
    case 'Zoom':cfg.zoom=v;break;
    case 'Striscia lunga':cfg.long=v;break;
    case 'Guadagno':cfg.gain=v;cfg.marks=[];break;
    case 'Velocità':cfg.speed=v;cfg.marks=[];break;
   }display();
  });
  host.querySelectorAll('[data-sheet]').forEach(el=>el.onclick=()=>{
   switch(el.dataset.sheet){
    case 'pair':pair=!pair;break;
    case 'over':over=!over;break;
    case 'clear':cfg.marks=[];redraw();return;
    case 'png':panels[0].firstChild.toBlob(blob=>download(blob,'ECG-'+all[a].label+'.png'));return;
   }display();
  });
 }
 display();
}
root.VisitaFoglio={draw,sheets};
})(window);
