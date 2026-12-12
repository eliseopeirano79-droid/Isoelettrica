/* Regressione end-to-end su Chrome/ChromeDriver installati nel runner GitHub.
   Per eseguirla in locale: ECO_BROWSER_TEST=1 node --test tests/eco-browser.test.cjs */
const test=require('node:test'), assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {spawn,execFileSync}=require('node:child_process');
const os=require('node:os');
const radice=path.join(__dirname,'..');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const listen=s=>new Promise((ok,no)=>s.once('error',no).listen(0,'127.0.0.1',()=>ok(s.address().port)));
test('Browser Eco: immagini e gesti sulla sonda nei localizzatori 3D e 2D',{skip:!process.env.GITHUB_ACTIONS && !process.env.ECO_BROWSER_TEST,timeout:process.env.ECO_GESTI?720000:300000},async()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'iso-eco-')), standalone=path.join(temp,'eco.html');
  execFileSync('python3',[path.join(radice,'tools/esporta-eco-offline.py'),standalone]);
  const server=http.createServer((req,res)=>{
    if(req.url==='/material-base.html' && process.env.ECO_MATERIAL_BASE){
      res.setHeader('Content-Type','text/html');fs.createReadStream(process.env.ECO_MATERIAL_BASE).pipe(res);return;
    }
    if(req.url==='/reference.html' && process.env.ECO_COMPARE_HTML){res.setHeader('Content-Type','text/html');fs.createReadStream(process.env.ECO_COMPARE_HTML).pipe(res);return;}
    if(req.url==='/standalone.html'){res.setHeader('Content-Type','text/html');fs.createReadStream(standalone).pipe(res);return;}
    const file=path.resolve(radice,'.'+new URL(req.url,'http://localhost').pathname);
    if(!file.startsWith(radice+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
    const tipi={'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary'};
    res.setHeader('Content-Type',tipi[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
  });
  const port=await listen(server), reserve=http.createServer(), wd=await listen(reserve);
  await new Promise(r=>reserve.close(r));
  const driver=spawn('chromedriver',['--port='+wd],{stdio:'ignore'});
  let startup;driver.on('error',e=>{startup=e;});
  const base='http://127.0.0.1:'+wd;
  let sid;
  async function request(url,method='GET',body) {
    const resp=await fetch(base+url,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    const json=await resp.json();if(!resp.ok)throw Error(json.value?.message||resp.statusText);return json.value;
  }
  const api=(p,m,b)=>request('/session/'+sid+p,m,b);
  const js=(script,...args)=>api('/execute/sync','POST',{script,args});
  async function wait(check,n=180) {for(let i=0;i<n;i++){if(await check())return;await sleep(200);}throw Error('Timeout: '+String(check));}
  const frame=()=>api('/execute/async','POST',{script:'const end=arguments[arguments.length-1]; requestAnimationFrame(()=>requestAnimationFrame(()=>end(true)));',args:[]});
  try {
    await wait(async()=>{if(startup)throw startup;try{return !!(await request('/status')).ready;}catch{return false;}});
    for(const mode of (process.env.ECO_GESTI?['3d']:['3d','2d'])){
      const args=['--headless=new','--no-sandbox','--disable-dev-shm-usage','--window-size=1280,980'];
      args.push(...(mode==='3d'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--disable-webgl']));
      sid=(await request('/session','POST',{capabilities:{alwaysMatch:{browserName:'chrome','goog:chromeOptions':{args}}}})).sessionId;
      if(process.env.ECO_MATERIAL_ONLY){
        await require('./support/eco-materiali.cjs')({api,js,frame,wait,port});
        break;
      }
      await api('/url','POST',{url:'http://127.0.0.1:'+port+'/index.html'});
      await js("window.ecoErrors=[];window.addEventListener('error',e=>ecoErrors.push(e.message));window.addEventListener('unhandledrejection',e=>ecoErrors.push(String(e.reason)));document.querySelector('#nav [data-v=eco]').click()");
      if(mode==='3d' && !process.env.ECO_GESTI){
        const sezioni=await js("return Array.from(document.querySelectorAll('#nav button[data-v]'),b=>b.dataset.v)");
        for(const id of sezioni.filter(id=>id!=='eco').concat('eco')){
          await js("document.querySelector('#nav button[data-v='+arguments[0]+']').click()",id);await frame();
          assert.deepEqual(await js("return Array.from(document.querySelectorAll('section.view.on'),e=>e.id)"),['v-'+id]);
        }
      }
      await wait(()=>js("return document.querySelector('#v-eco').dataset.torace==='1' && !!window.ISO_ECO?.stato().pronto"));
      await js("document.querySelector('#ecoTD').click()");await frame();
      assert.equal(await js('return ISO_ECO.stato().localizzatore'),mode);
      const views=await js("return [...document.querySelectorAll('#ecoViste [data-v]')].map(b=>b.dataset.v)");
      assert.equal(views.length,15);
      await js("document.querySelector('#ecoMateriali').click()");
      await frame();
      assert.equal(await js("return document.querySelector('#ecoMateriali').getAttribute('aria-pressed')"),'true');
      await js("document.querySelector('#ecoColor').click()");await frame();
      assert.equal(await js("return document.querySelector('#ecoMateriali').getAttribute('aria-pressed')"),'false');
      await js("document.querySelector('#ecoColor').click();document.querySelector('#ecoTS').click()");
      await frame();
      assert.equal(await js("return document.querySelector('#ecoTS').getAttribute('aria-pressed')"),'true');
      await js("document.querySelector('#ecoTD').click()");await frame();
      if(mode==='3d') {
        const start=await js('return ISO_ECO._geo().mi');
        await js("document.querySelector('#ecoMappa').click()");await frame();
        assert.equal(await js('return ISO_ECO.stato().localizzatore'),'2d');
        await js("document.querySelector('#ecoMappa').click()");await frame();
        assert.equal(await js('return ISO_ECO.stato().localizzatore'),'3d');
        assert.deepEqual(await js('return ISO_ECO._geo().mi'),start);
      }
      if(process.env.ECO_GESTI){
        await require('./support/eco-gesti.cjs')({api,js,frame},process.env.ECO_GESTI.split(','));
        await api('','DELETE');sid=null;continue;
      }
      let idx=0;
      for(const id of views){
        await js("ISO_ECO.vista(arguments[0]);const e=document.querySelector('#ecoCine');e.value=415;e.dispatchEvent(new Event('input'))",id);
        await frame();
        const rep=await js(`const e=document.querySelector('#ecoTela'), s=ISO_ECO.stato();
          const small=document.createElement('canvas');small.width=184;small.height=138;const c=small.getContext('2d');c.drawImage(e,0,0,184,138);
          if(!window.ecoMosaico){const m=document.createElement('canvas');m.width=920;m.height=492;window.ecoMosaico=m;}
          const mc=ecoMosaico.getContext('2d'), ix=arguments[0]%5*184, iy=Math.floor(arguments[0]/5)*164;
          mc.drawImage(small,ix,iy);mc.fillStyle='#fff';mc.font='14px sans-serif';mc.fillText(arguments[1],ix+5,iy+155);
          const rgb=c.getImageData(0,0,184,138).data;let lit=0;for(let k=0;k<rgb.length;k+=4)if(rgb[k]>45)lit++;
          return [s.vista,s.fase,s.catene,lit];`,idx++,id.toUpperCase());
        assert.equal(rep[0],id);assert.ok(Math.abs(rep[1]-.415)<.001);assert.ok(rep[2]>0 && rep[3]>20,id+': '+rep);
      }
      if(mode==='3d')console.log('ECO_MOSAICO_JPEG '+await js("return ecoMosaico.toDataURL('image/jpeg',.49).split(',')[1]"));
      await js("ISO_ECO.vista('a4c');document.querySelector('#eco3d').scrollIntoView({block:'center'})");await frame();
      const pose=()=>js("return [ISO_ECO._geo().mi.slice(0,2),...['ecoRot','ecoFan','ecoInc'].map(id=>Number(document.getElementById(id).value))]");
      for(const man of ['presa','anello','fan','rock']){
        for(const dir of [-1,1]){
          await js("document.querySelector('#ecoZero').click();document.querySelector('#ecoManovra').value=arguments[0]",man);await frame();
          const before=await pose();
          const [x,y]=await js('return ISO_ECO._sonda().map(Math.round)');
          const hit=await js("const e=document.elementFromPoint(...arguments);return [e?.id,e?.tagName]",x,y);
          await api('/actions','POST',{actions:[{type:'pointer',id:'mano',parameters:{pointerType:'mouse'},actions:[
            {type:'pointerMove',duration:0,x,y},{type:'pointerDown',button:0},{type:'pointerMove',duration:110,x:x+dir*24,y:y+dir*15},{type:'pointerUp',button:0}]}]});
          await frame();assert.notDeepEqual(await pose(),before,mode+' '+man+' '+dir+' punta '+[x,y]+' su '+hit);
        }
      }
      if(mode==='3d'){
        await api('/window/rect','POST',{width:430,height:880});await frame();
        await js("document.querySelector('#ecoZero').click();document.querySelector('#ecoManovra').value='auto';document.querySelector('#eco3d').scrollIntoView({block:'center'})");await frame();
        const [x,y]=await js("const b=document.querySelector('#eco3d').getBoundingClientRect();return [Math.round(b.left+b.width*.52),Math.round(b.top+b.height*.55)]");
        const ecoIniziale=await js('return ISO_ECO._geo().mi');
        const touch=(id,verso)=>({type:'pointer',id,parameters:{pointerType:'touch'},actions:[
          {type:'pointerMove',duration:0,x:x+verso*20,y},{type:'pointerDown',button:0},
          {type:'pointerMove',duration:130,x:x+verso*40,y:y+4},{type:'pointerUp',button:0}]});
        await api('/actions','POST',{actions:[touch('indice',-1),touch('medio',1)]});await frame();
        assert.deepEqual(await js('return ISO_ECO._geo().mi'),ecoIniziale,'Il pinch cambia lo zoom del localizzatore mantenendo la posa');
        await api('/window/rect','POST',{width:1280,height:980});await frame();
      }
      await js("document.querySelector('#ecoZero').click();document.querySelector('#ecoStudio').open=true; document.querySelector('#ecoArchivio').open=true;");
      for(const v of ['biplano','mitrale','tricuspide','aortica','polmonare']){
        await js("const e=document.querySelector('#ecoStudioModo');e.value=arguments[0];e.dispatchEvent(new Event('change'))",v);await frame();
        assert.ok(await js("return document.querySelector('#ecoStudioTela').toDataURL('image/png').length>1900"),v);
      }
      if(mode==='3d'){
        for(const [i,val] of ['mitrale','tricuspide','aortica','polmonare'].entries())for(const [j,phase] of [180,540].entries()){
          await js("const c=document.querySelector('#ecoCine'),e=document.querySelector('#ecoStudioModo');e.value=arguments[0];e.dispatchEvent(new Event('change'));c.value=arguments[1];c.dispatchEvent(new Event('input'))",val,phase);
          await frame();
          await js(`if(!window.valveGrid){const m=document.createElement('canvas');m.width=800;m.height=320;window.valveGrid=m;}
            const m=window.valveGrid.getContext('2d'),x=arguments[0]*200,y=arguments[1]*160;
            m.drawImage(document.querySelector('#ecoStudioTela'),x,y,200,126);m.fillStyle='#fff';m.font='14px sans-serif';
            m.fillText(arguments[2],x+8,y+147);`,i,j,val+' · '+(j?'diastole':'sistole'));
        }
        console.log('ECO_VALVOLE_JPEG '+await js("return valveGrid.toDataURL('image/jpeg',.72).split(',')[1]"));
      }
      await js("document.querySelector('#ecoIspeziona').click()"); await frame();
      for(const val of ['polmonare','valvola-mitrale','valvola-tricuspide','valvola-aortica','valvola-polmonare']){
        await js("const dlg=document.querySelector('.eco-ispezione'), e=dlg.querySelector('select'),p=dlg.querySelector('input');e.value=arguments[0];e.dispatchEvent(new Event('change'));p.value=475;p.dispatchEvent(new Event('input'))",val);await frame();
        assert.ok(await js("const e=document.querySelector('.eco-ispezione canvas'),c=e.getContext('2d'),px=c.getImageData(0,0,e.width,e.height).data;let n=0;for(let i=3;i<px.length;i+=16)if(px[i])n++;return n>150"),val);
      }
      await js("document.querySelector('.eco-ispezione').close()");
      await js("document.querySelector('#ecoAcquisisci').click()");assert.equal(await js("return document.querySelectorAll('#ecoAcquisizioni figure').length"),1);
      await js("document.querySelector('#ecoPW').click();document.querySelector('#ecoNyq').value=55;document.querySelector('#ecoNyq').dispatchEvent(new Event('input'))");
      assert.equal(await js("return document.querySelector('#ecoNyqV').textContent"),'55 cm/s');
      await js("document.querySelector('#ecoPWSorgente').value='tessuto';document.querySelector('#ecoPWSorgente').dispatchEvent(new Event('change'));document.querySelector('#ecoColor').click();document.querySelector('#ecoPausa').click()");
      await frame();await frame();assert.equal(await js("return document.querySelector('#ecoNyqV').textContent"),'15 cm/s');
      await js("document.querySelector('#ecoTD').click();document.querySelector('#ecoPW').click()");
      if(mode==='3d') {
        for(const les of ['sa','ia','sm','im','it'])for(const grado of ['lieve','moderata','severa']){
          await js("document.querySelector('[data-l='+arguments[0]+']').click();document.querySelector('[data-g='+arguments[1]+']').click()",les,grado);
          for(const [r,f,b,z] of [[-180,-45,45,8],[180,45,-45,24],[0,0,0,16]]) {
            await js("for(const [i,id] of ['ecoRot','ecoFan','ecoInc','ecoProf'].entries()){const e=document.getElementById(id);e.value=arguments[i];e.dispatchEvent(new Event('input'))}",r,f,b,z);
            await frame();assert.ok(await js("return ISO_ECO._geo().mi.every(Number.isFinite)"),les+' '+grado);
          }
        }
        await js("document.querySelector('#ecoValv [data-l=\"\"]').click();document.querySelector('#ecoZero').click()");
        await frame();
        for(const k of ['a4c-d','a2c-d','a4c-s','a2c-s']) {
          await js("document.querySelector('#ecoSimScelta').value=arguments[0];document.querySelector('#ecoSimInizia').click()",k);await frame();
          const total=await js(`const e=document.querySelector('#ecoTela'),box=e.getBoundingClientRect(),g=ISO_ECO._geo();
            const x=e.width/2,y=e.height*.57,scale=arguments[0].endsWith('s')?.70:1;
            for(let i=0;i<=16;i++){const a=Math.PI*i/16;
              const u=x+scale*e.width*.09*Math.cos(a),v=y-scale*e.height*.18*Math.sin(a);
              e.dispatchEvent(new PointerEvent('pointerdown',{clientX:box.left+u*box.width/e.width,clientY:box.top+v*box.height/e.height,bubbles:true}));}
            document.querySelector('#ecoSimFine').click();return document.querySelector('#ecoSimRis').textContent;`,k);
          assert.ok(total.includes(k.toUpperCase()),k+': '+total);
        }
        assert.match(await js("return document.querySelector('#ecoSimRis').textContent"),/FE \d+%/);
      }
      assert.deepEqual(await js('return window.ecoErrors'),[]);
      await api('/url','POST',{url:'http://127.0.0.1:'+port+'/standalone.html'});
      await wait(()=>js("return !!window.ISO_ECO?.stato().pronto && document.querySelector('#v-eco').dataset.torace==='1'"));
      assert.equal(await js("return [...document.querySelectorAll('#ecoViste [data-v]')].length"),15);
      assert.deepEqual(await js("return performance.getEntriesByType('resource').map(e=>e.name).filter(n=>/^https?:/.test(n) && !n.endsWith('favicon.ico'))"),[]);
      if(mode==='3d'){
        await js("document.getElementById('ecoImmersiva').click();");await frame();
        assert.equal(await js("return document.getElementById('ecoImmersiva').getAttribute('aria-pressed')"),'true');
        for(let i=0;i<2;i++){
          await js("document.getElementById('ecoTema').click()");await frame();
          const t=await js("const root=document.documentElement,header=document.querySelector('.eco-header');return [root.dataset.theme,getComputedStyle(header).backgroundColor]");
          assert.equal(t[1],t[0]==='light'?'rgb(248, 251, 247)':'rgb(20, 32, 41)');
          if(process.env.ECO_COMPARE_HTML){
            const photo=await api('/goog/cdp/execute','POST',{cmd:'Page.captureScreenshot',params:{format:'jpeg',quality:60}});
            for(let j=0;j<photo.data.length;j+=16000)console.log('ECO_TEMA '+t[0]+' '+j+' '+photo.data.slice(j,j+16000));
          }
        }
        await js("document.getElementById('ecoImmersiva').click();document.getElementById('ecoDiagnostica').open=true;document.getElementById('ecoAuditBordi').click();");await frame();
        assert.match(await js("return document.getElementById('ecoDiagEsito').textContent"),/incroci interni/);
        await js("document.getElementById('ecoAuditBordi').click();document.getElementById('ecoDiagnostica').open=false;");
        // Il confronto usa uno stesso settore fisico, identica posa, cine e risoluzione.
        const versions=process.env.ECO_COMPARE_HTML ? ['479','478'] : ['479'];
        for(const version of versions){
          if(version==='478')await api('/url','POST',{url:'http://127.0.0.1:'+port+'/reference.html'});
          await wait(()=>js("return !!window.ISO_ECO?.stato().pronto && document.querySelector('#v-eco').dataset.torace==='1'"));
          await js("const el=document.getElementById('ecoTela');el.style.width='640px';el.style.height='410px';if(document.getElementById('ecoOssa').classList.contains('on'))document.getElementById('ecoOssa').click();");
          for(const [idx,[view,les,phase,angle]] of [['a4c','im',180,0],['a4c','',510,0],['psax-pm','',340,12],['rv-out','',175,-6]].entries()){
            await js(`const q=id=>document.getElementById(id);ISO_ECO.vista(arguments[0]);q('ecoZero').click();
              document.querySelector('#ecoValv [data-l="'+arguments[1]+'"]').click();
              document.querySelector('[data-g="moderata"]').click();
              for(const [id,value] of [['ecoFan',arguments[3]],['ecoCine',arguments[2]]]){q(id).value=value;q(id).dispatchEvent(new Event('input'));}
              if(q('ecoColor').classList.contains('on')!==arguments[4])q('ecoColor').click();`,view,les,phase,angle,idx!==2);
            await frame();await frame();
            if(version==='479' && idx===0){
              const colorCount=await js("const c=ISO_ECO._color();if(!c)return 0;const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n");
              assert.ok(colorCount>4,'Color attivo nel rigurgito mitralico: '+colorCount);
            }
            const shot=await js("const c=document.createElement('canvas');c.width=512;c.height=328;c.getContext('2d').drawImage(document.getElementById('ecoTela'),0,0,512,328);return c.toDataURL('image/jpeg',.72).split(',')[1]");
            console.log('ECO479_COMPARE_'+version+'_'+idx+' '+shot);
          }
          if(version==='479'){
            await js("document.getElementById('ecoAcquisisci').click();document.querySelector('button[data-mode=avanzata]').click();");
            assert.equal(await js("return document.getElementById('v-eco').dataset.mode"),'avanzata');
            assert.equal(await js("return ISO_ECO.stato().fan"),-6);
            await js("document.querySelector('button[data-mode=guida]').click()");
            assert.ok(await js("return document.querySelectorAll('#ecoAcquisizioni figure').length>0"));
          }
          if(process.env.ECO_COMPARE_HTML){
              await js("ISO_ECO.vista('a4c');document.getElementById('ecoZero').click();");
              for(const angle of [0,-2,-4,-6,-8,-10,-12]){
                await js("for(const [id,value] of [['ecoFan',arguments[0]],['ecoCine',510]]){const e=document.getElementById(id);e.value=value;e.dispatchEvent(new Event('input'));}",angle);
                await frame();
                const image=await js("const c=document.createElement('canvas');c.width=420;c.height=269;c.getContext('2d').drawImage(document.getElementById('ecoTela'),0,0,420,269);return c.toDataURL('image/jpeg',.67).split(',')[1]");
                console.log('ECO479_CINE_'+version+'_'+Math.abs(angle)+' '+image);
              }
          }
        }
      }
      await api('','DELETE');sid=null;
    }
  } finally {if(sid)await api('','DELETE').catch(()=>{});driver.kill();server.closeAllConnections();await new Promise(r=>server.close(r));fs.rmSync(temp,{recursive:true,force:true});}
});
