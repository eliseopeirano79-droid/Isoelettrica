"""Prove geometriche e raster sulle 15 finestre. Nessuna valutazione clinica."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import threading,os,json,base64,io
from PIL import Image,ImageDraw,ImageFont
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
out=Path(os.environ.get('OUT','/tmp/matrice48'));out.mkdir(exist_ok=True,parents=True)
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:%s/?preview'%server.server_port
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--disable-gpu-compositing','--no-sandbox','--disable-webgl'])
    p=browser.new_page(viewport={'width':1340,'height':1000})
    errors=[]
    p.on('pageerror',lambda e: (errors.append(str(e)),print(e,e.stack[:250])))
    p.goto(url);p.locator('#nav [data-v=eco]').click()
    p.wait_for_function("document.querySelector('#v-eco').dataset.torace && window.ISO_ECO?.stato().pronto",timeout=60000)
    p.locator('#ecoTD').click()
    p.screenshot(path=out/'console.png')
    views=p.locator('#ecoVistaAttiva option').evaluate_all('(a)=>a.map(v=>v.value)')
    assert len(views)==15
    results=[]
    for row,v in enumerate(views):
        p.select_option('#ecoVistaAttiva',v)
        p.locator('#ecoTD').click()
        frames=p.evaluate("""async()=>{
          const q=id=>document.getElementById(id),api=ISO_ECO.pratica, out=[];
          const wait=()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
          const slider=(id,x)=>{const a=q(id);a.value=x;a.dispatchEvent(new Event('input',{bubbles:true}));};
          const frame=async label=>{await wait(); const f=api.frame();out.push({label,...f});};
          await frame('TD');const before=api.pose();
          q('ecoTS').click();await frame('TS');
          slider('ecoFan',-15);slider('ecoRot',8);await frame('Obliqua -');
          slider('ecoFan',15);slider('ecoRot',-8);await frame('Obliqua +');
          slider('ecoRot',0);q('ecoColor').click();
          slider('ecoCine',180);
          for(const j of [-9,-6,-3,0,3,6,9]){slider('ecoFan',j);await frame('Color '+j);}
          if(!api.resume(before))throw Error('ripristino');await frame('Ritorno');
          return out;
        }""")
        assert frames[-1]['pose']['plane']==frames[0]['pose']['plane']
        assert all(f['quality']['ok'] for f in frames[:2]),v
        assert all(not f['quality']['ok'] for f in frames[2:4]),v
        assert all(f['mode']=='Color' for f in frames[4:11])
        if v in ['a4c','a2c']:assert any(f['quality']['short'] for f in frames[2:4])
        assert frames[0]['pose']['base']['idVista']==v and len(set(a['image'] for a in frames))>6
        for j,f in enumerate(frames):
            data=base64.b64decode(f.pop('image').split(',')[1])
            (out/('%02d-%02d.jpg'%(row,j))).write_bytes(data)
        results.append({'view':v,'frames':frames})
        print(v,frames[0]['quality']['ok'],frames[0]['quality']['labels'],frames[0]['quality']['missing'],frames[0]['quality']['short'])
    # La console deve modificare soltanto l'acquisizione a cuore fermo.
    p.select_option('#ecoVistaAttiva','a4c')
    p.locator('#ecoTD').click()
    p.locator('summary').filter(has_text='Immagine e misure').first.click()
    p.locator('#ecoCW').click()
    p.locator('#ecoSettore').press('Home')
    p.locator('#ecoContatto').press('Home')
    p.wait_for_timeout(450)
    def frame():
        return p.evaluate('ISO_ECO.pratica.frame()')
    blank=frame()
    assert blank['pose']['base']['sector']==40 and blank['pose']['base']['contact']==0
    assert not blank['quality']['ok'] and not blank['samples'] and 'Contatto' in blank['quality']['msg']
    p.locator('#ecoContatto').press('End')
    p.wait_for_timeout(450)
    narrow=frame()
    p.locator('#ecoSettore').press('End')
    p.wait_for_timeout(450)
    full=frame()
    assert full['pose']['plane']==blank['pose']['plane']==narrow['pose']['plane']
    assert len({blank['image'],narrow['image'],full['image']})==3
    assert full['quality']['ok']
    p.locator('#ecoIndietro').click()
    p.wait_for_timeout(450)
    assert frame()['pose']['base']['sector']==40
    for name,val in [('contatto',blank),('stretto',narrow),('esteso',full)]:
        (out/(name+'.jpg')).write_bytes(base64.b64decode(val['image'].split(',')[1]))
    print('Settore, contatto, perdita Doppler e ripristino OK')
    assert not errors,errors
    (out/'matrice.json').write_text(json.dumps(results,ensure_ascii=False,indent=1))
    browser.close()
    font='DejaVuSans.ttf'
    for k,cols in [('sezioni',[0,1,2,3,7,11]),('movimento',list(range(4,11)))]:
        sheet=Image.new('RGB',(140+280*len(cols),68+15*190),'#101e29')
        art=ImageDraw.Draw(sheet)
        for j,i in enumerate(cols):
            art.text((143+j*280,22),results[0]['frames'][i]['label'],font=ImageFont.truetype(font,21),fill='#b7d9de')
        for row,v in enumerate(views):
            y=65+row*190
            art.text((12,y+65),v,font=ImageFont.truetype(font,22),fill='#aaefcb')
            for j,i in enumerate(cols):
                im=Image.open(out/('%02d-%02d.jpg'%(row,i)))
                im.thumbnail((276,186))
                sheet.paste(im,(140+j*280,y))
        sheet.save(out/(k+'.jpg'),quality=92)
