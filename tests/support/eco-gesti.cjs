// Trascinamenti W3C sulla superficie della sonda. Il cine fermo isola il piano di taglio.
const assert=require('node:assert/strict');
const gestures=[
  ['traslazione-x','presa',36,0],['traslazione-y','presa',0,36],
  ['diagonale-1','presa',25,25],['diagonale-2','presa',25,-25],
  ['ventaglio','fan',0,68],['bascula','rock',68,0],['rotazione','anello',72,0],['combinata','coda',42,54]
];
async function sweep({api,js,frame},views){
  const actions=(steps)=>api('/actions','POST',{actions:[{type:'pointer',id:'sonda',parameters:{pointerType:'mouse'},actions:steps}]});
  const move=(x,y,duration=70)=>({type:'pointerMove',duration,x,y});
  const anomalie=[];
  for(const view of views){
    await js("ISO_ECO.vista(arguments[0]);document.getElementById('eco3d').scrollIntoView({block:'center'});window.framesSonda=document.createElement('canvas');framesSonda.width=1050;framesSonda.height=1024;",view);await frame();
    const summary=[];
    for(const [row,[label,tool,dx,dy]] of gestures.entries()){
      await js("const q=id=>document.getElementById(id);q('ecoZero').click();q('ecoManovra').value=arguments[0];q('ecoManovra').dispatchEvent(new Event('change'));q('ecoCine').value=arguments[1];q('ecoCine').dispatchEvent(new Event('input'));",tool,row%2===0?510:180);
      await frame();
      const start=await js(`const canvas=document.getElementById('eco3d'),b=canvas.getBoundingClientRect(),p=ISO_ECO._sonda();
        const clamp=(v,min,max)=>Math.round(Math.max(min,Math.min(v,max)));
        for(const offset of [0,32,-32,64,-64,96,-96]){
          const x=clamp(p[0],b.left+80,b.right-80),y=clamp(p[1]+offset,b.top+80,b.bottom-80);
          if(document.elementFromPoint(x,y)===canvas)return [x,y];
        }
        throw Error('Superficie della sonda coperta dai comandi');`);
      const position=t=>move(start[0]+Math.round(dx*t),start[1]+Math.round(dy*t));
      // La 47.9 iniziale espone l’inclinazione combinata solo sulla coda della sonda.
      // Per confrontare entrambi i motori con gesti selezionabili, componi due prese.
      const combined=tool==='coda';
      if(!combined)await actions([move(...start,0),{type:'pointerDown',button:0}]);
      const traces=[];
      for(const [col,t] of [-1,-.5,0,.5,1].entries()){
        if(combined){
          await js("document.getElementById('ecoZero').click()");await frame();
          for(const [mode,x,y] of [['fan',0,dy],['rock',dx,0]]){
            await js("document.getElementById('ecoManovra').value=arguments[0]",mode);
            await actions([move(...start,0),{type:'pointerDown',button:0},move(start[0]+Math.round(x*t),start[1]+Math.round(y*t)),{type:'pointerUp',button:0}]);await frame();
          }
        }else{await actions([position(t)]);await frame();}
        const v=await js(`const e=document.getElementById('ecoTela'),g=framesSonda.getContext('2d'),x=arguments[0]*210,y=arguments[1]*128;
          g.drawImage(e,x,y,210,110);g.fillStyle='#112327';g.fillRect(x,y+110,210,18);
          g.fillStyle='#ebf1ed';g.font='12px Arial';g.fillText(arguments[2]+'  '+arguments[3],x+5,y+123);
          const s=ISO_ECO.stato();return [s.rot,s.fan,s.incl,...ISO_ECO._geo().contattoCm].map(v=>Math.round(v*100)/100);`,col,row,label,t);
        traces.push(v);
      }
      if(!combined){await actions([position(0),{type:'pointerUp',button:0}]);await frame();}
      assert.ok(traces.every(a=>a.every(Number.isFinite)),view+' '+label);
      if(!traces.some((a,i)=>i && a.some((n,j)=>Math.abs(n-traces[0][j])>.1)))anomalie.push(view+' '+label);
      summary.push(traces);
    }
    const jpg=await js("return framesSonda.toDataURL('image/jpeg',.66).split(',')[1]");
    for(let i=0;i<jpg.length;i+=16000)console.log('ECO_GESTI '+view+' '+i+' '+jpg.slice(i,i+16000));
    console.log('ECO_POSE '+view+' '+JSON.stringify(summary));
  }
  assert.deepEqual(anomalie,[],'Trascinamenti senza movimento');
}
module.exports=sweep;
