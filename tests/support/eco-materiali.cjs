/* Reperi nel piano in cm, lontani da lembi, papillari e contorni. Le classi
   della fixture derivano dalle intersezioni triangolari in cinque direzioni
   oblique, indipendenti dai tre assi del volume. 1 = sangue, 2 = parete. */
const assert=require('node:assert/strict');
const casi=require('./eco-materiali.json');
module.exports=async function verifica({api,js,frame,wait,port}){
  const precedenti=new Map();
  for(const version of process.env.ECO_MATERIAL_BASE?['491','492']:['492']){
    const path=version==='491'?'material-base':'standalone';
    await api('/url','POST',{url:'http://127.0.0.1:'+port+'/'+path+'.html'});
    await wait(()=>js("return !!window.ISO_ECO?.stato().pronto && document.querySelector('#v-eco').dataset.torace==='1'"));
    const totale={sangue:0,parete:0,falsiPieni:0,falsiVuoti:0};
    for(const caso of casi){
      await js(`ISO_ECO.vista(arguments[0].id);document.querySelector('#ecoZero').click();
        const h=document.querySelector('#ecoOssa');if(h.classList.contains('on'))h.click();
        for(const [id,value] of [['ecoRot',arguments[0].rot],['ecoFan',arguments[0].fan],['ecoInc',arguments[0].rock],['ecoCine',0]]){
          const el=document.getElementById(id);el.value=value;el.dispatchEvent(new Event('input'));
        }`,caso);
      await frame();await frame();
      const r=await js(`const caso=arguments[0],m=ISO_ECO._masc,g=ISO_ECO._geo(),c=m.getContext('2d');
        const data=c.getImageData(0,0,m.width,m.height).data,r=[0,0,0,0],errori=[];
        for(const [u,d,tipo] of caso.points){
          const x=Math.floor((g.apE[0]+(u-caso.ap[0])*g.cmPx)*m.width/g.W);
          const y=Math.floor((g.apE[1]+(d-caso.ap[1])*g.cmPx)*m.height/g.H);
          if(x<1||y<1||x+1>=m.width||y+1>=m.height)continue;
          const v=data[4*(y*m.width+x)];r[tipo-1]++;
          if(tipo===1 && v>=88 || tipo===2 && v<88){
            r[tipo+1]++;const px=(x+.5)/m.width,py=(y+.5)/m.height;
            errori.push([u,d,tipo,v,px,py,ISO_ECO._materiale?.(px,py)]);
          }
        }return [r,errori];`,caso);
      ['sangue','parete','falsiPieni','falsiVuoti'].forEach((k,i)=>totale[k]+=r[0][i]);
      const key=caso.id+'_'+caso.fan;
      if(r[1].length)console.log('ECO_MATERIALI_PUNTI',version,key,JSON.stringify(r[1]));
      if(version==='491')precedenti.set(key,r[1]);
      else if(precedenti.has(key)){
        const stessi=(a,b)=>a[0]===b[0] && a[1]===b[1];
        const risolti=precedenti.get(key).filter(p=>!r[1].some(q=>stessi(p,q)));
        const residui=r[1].filter(p=>!precedenti.get(key).some(q=>stessi(p,q)));
        if(risolti.length || residui.length)console.log('ECO_MATERIALI_DELTA',key,JSON.stringify({risolti,residui}));
      }
      if(caso.fan===0 || caso.id==='a4c' || caso.id==='sub-vci' || caso.id==='rv-out'){
        const img=await js(`const c=document.createElement('canvas');c.width=360;c.height=238;
          c.getContext('2d').drawImage(document.querySelector('#ecoTela'),0,0,c.width,c.height);
          return c.toDataURL('image/jpeg',.75).split(',')[1];`);
        console.log('ECO_MATERIALI_IMG_'+version+'_'+caso.id+'_'+caso.fan+' '+img);
      }
    }
    console.log('ECO_MATERIALI_ESITO',version,JSON.stringify(totale));
    if(version==='492'){
      assert.ok(totale.sangue>200 && totale.parete>100);
      assert.deepEqual([totale.falsiPieni,totale.falsiVuoti],[0,0],
        'Il segnale al centro dei campioni di riferimento deve rispettare il materiale: '+JSON.stringify(totale));
    }
  }
};
