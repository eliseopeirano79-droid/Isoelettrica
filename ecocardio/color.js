// Flusso parametrico in 3D. Le velocità sono in m/s, la posizione in unità dell’atlante.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EcoColor = factory();
})(globalThis, function() {
  'use strict';
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const clamp = (x,min,max) => Math.min(max,Math.max(min,x));
  const defaults = {scale:65, gain:75, baseline:0, persistence:25, filter:3, invert:false,
    x:50,y:51,width:65,height:68,vectors:false};
  function bounds(s) {
    const n=s.scale/100, shift=s.baseline/100*n;
    return {low:shift-n,high:shift+n};
  }
  function wrap(v,low,high) {
    if (v>=low && v<=high) return v;
    const span=high-low;
    return ((v-low)%span+span)%span+low;
  }
  // L’origine e la direzione del getto sono espresse negli assi della sonda.
  function project(j, p) {
    const rel=j.o.map((v,i)=>v-p.o[i]);
    return {x:dot(rel,p.u),y:dot(rel,p.d),z:dot(rel,p.n),u:dot(j.d,p.u),d:dot(j.d,p.d),
      n:dot(j.d,p.n),length:j.L,r0:j.w0/2,r1:j.w1/2,v:j.v,pisa:j.pisa||0};
  }
  function sample(j,x,y) {
    const dx=x-j.x,dy=y-j.y,ax=dx*j.u+dy*j.d-j.z*j.n;
    if(ax<0 && j.pisa){
      // Convergenza emisferica ridotta: velocità radiale verso l’orifizio,
      // attenuata con l’inverso del quadrato della distanza.
      const radius=Math.hypot(dx,dy,j.z),depth=Math.hypot(x,y);
      if(!depth || !radius || radius>=j.pisa)return 0;
      const speed=j.v*Math.min(1,j.r0*j.r0/(radius*radius))*(1-radius/j.pisa);
      return speed*(dx*x+dy*y)/(radius*depth);
    }
    if (ax<0 || ax>j.length) return 0;
    const r=j.r0+(j.r1-j.r0)*ax/j.length;
    const dist2=Math.max(0,dx*dx+dy*dy+j.z*j.z-ax*ax);
    if (dist2>=r*r || !r) return 0;
    const depth=Math.hypot(x,y);
    const axial=j.u*x+j.d*y;
    return depth && axial ? -j.v*(1-dist2/(r*r))*axial/depth : 0;
  }
  function rgb(q,invert) {
    const t=Math.min(1,Math.abs(q)), bright=Math.round(88+167*t), mid=Math.round(17+178*t*t);
    return (q>=0)!==invert ? [bright,mid,26] : [26,mid,bright];
  }
  function box(s) {
    const w=s.width/100,h=s.height/100,x=clamp(s.x/100-w/2,0,1-w),y=clamp(s.y/100-h/2,0,1-h);
    return {x,y,w,h};
  }
  // Per una linea di corrente che rimane nella fetta, una parete interposta
  // interrompe il getto anche sul lato opposto. Per i getti che entrano
  // obliquamente si controlla soltanto il tratto effettivamente nella fetta.
  function blocked(j,u,d,px,py,wall,w,h,toX,toY){
    const ax=(u-j.x)*j.u+(d-j.y)*j.d-j.z*j.n;
    const maxR=Math.max(j.r0,j.r1,j.pisa), distance=Math.abs(j.z);
    const fraction=distance>maxR && Math.abs(ax*j.n)>1e-8?Math.min(1,(distance-maxR)/Math.abs(ax*j.n)):0;
    const startX=toX(j.x)+(px-toX(j.x))*fraction,startY=toY(j.y)+(py-toY(j.y))*fraction;
    const dx=px-startX,dy=py-startY,steps=Math.ceil(Math.max(Math.abs(dx),Math.abs(dy)));
    for(let n=1;n<steps;n++){
      const x=Math.floor(startX+dx*n/steps),y=Math.floor(startY+dy*n/steps);
      if(x>=0&&y>=0&&x<w&&y<h&&wall[y*w+x])return true;
    }
    return false;
  }
  function crea() {
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    let im, previous, field, lastPlane, lastPhase, lastKey;
    function render(s,frame) {
      const {P,ox,oy,S,W,H,wall,w,h,inside,jets,phase,dt}=frame;
      if (!im || canvas.width!==w || canvas.height!==h) {
        canvas.width=w;canvas.height=h;im=ctx.createImageData(w,h);
        previous=new Float32Array(w*h);field=new Float32Array(w*h);lastPlane=null;
      }
      const roi=box(s), {low,high}=bounds(s), key=[s.scale,s.filter,s.baseline,s.gain,s.invert,s.x,s.y,s.width,s.height,frame.caseKey].join('/');
      if(lastPlane!==P || key!==lastKey || (lastPhase!=null && Math.abs(phase-lastPhase)>.16))previous.fill(0);
      const retention=phase===lastPhase && P===lastPlane && key===lastKey ? 0 : s.persistence ? Math.exp(-dt/(.0018*s.persistence)) : 0;
      lastKey=key;lastPlane=P;lastPhase=phase;field.fill(0);im.data.fill(0);
      const sx=W/w, sy=H/h;
      const toX=x=>(ox+x*S)/sx,toY=y=>(oy+y*S)/sy;
      for (const jet of jets) {
        const j=project(jet,P),r=Math.max(j.r0,j.r1,j.pisa);
        const endX=j.x+j.u*j.length,endY=j.y+j.d*j.length;
        const x0=Math.max(0,Math.ceil(roi.x*w-.5),Math.floor((ox+(Math.min(j.x,endX)-r)*S)/sx));
        const y0=Math.max(0,Math.ceil(roi.y*h-.5),Math.floor((oy+(Math.min(j.y,endY)-r)*S)/sy));
        const x1=Math.min(w,Math.ceil((roi.x+roi.w)*w-.5),Math.ceil((ox+(Math.max(j.x,endX)+r)*S)/sx));
        const y1=Math.min(h,Math.ceil((roi.y+roi.h)*h-.5),Math.ceil((oy+(Math.max(j.y,endY)+r)*S)/sy));
        for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
          const i=y*w+x;if(wall[i] || !inside[i])continue;
          const u=((x+.5)*sx-ox)/S,d=((y+.5)*sy-oy)/S;
          if(d<=0 || Math.abs(u)>d || u*u+d*d>P.prof*P.prof)continue;
          const v=sample(j,u,d);
          if(Math.abs(v)>Math.abs(field[i]) && !blocked(j,u,d,x+.5,y+.5,wall,w,h,toX,toY))field[i]=v;
        }
      }
      for(let i=0;i<field.length;i++) {
        let v=field[i];
        if (!v || Math.abs(v)*100<s.filter || wall[i] || !inside[i]) {previous[i]=0;continue;}
        if(previous[i])v=retention*previous[i]+(1-retention)*v;
        previous[i]=v;
        const measured=wrap(v,low,high), q=measured/(measured<0?-low:high);
        const alpha=clamp((s.gain/75)*Math.sqrt(Math.min(1,Math.abs(v)/(.01+s.scale/100)))*1.65,0,1);
        im.data.set(rgb(q,s.invert),4*i); im.data[4*i+3]=Math.round(238*alpha);
      }
      ctx.putImageData(im,0,0);return canvas;
    }
    return {render};
  }
  return {defaults,bounds,wrap,rgb,box,project,sample,blocked,crea};
});
