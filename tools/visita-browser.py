"""Eseguire da radice. Richiede Playwright Python con Chromium o WebKit."""
import os, json, threading, time, sys
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
out=Path(os.environ.get('OUT','/tmp/visita-48'))
out.mkdir(exist_ok=True,parents=True)
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:%s/'%server.server_port
centres=[(94,208),(906,208),(94,525),(906,525),(450,325),(530,325),(570,357),(610,389),(687,389),(758,389)]
def snap(name):
    p.wait_for_timeout(450 if not gl else 1700)
    p.screenshot(path=out/(name+'.png'))
def do(cmd): p.locator('#vs [data-do="'+cmd+'"]').first.click()
def goto(i,variant=0,resume=False):
    p.locator('#vsVariant').select_option(index=variant)
    do(('resume-' if resume else 'start-')+str(i))
    p.locator('#vsPatient').wait_for(state='attached')
def wire(i): p.locator('#vs [data-wire="'+str(i)+'"]').click()
def pos(x,y):
    r=p.locator('#vs .vs-map').bounding_box()
    z=min(r['width']/1000,r['height']/680)
    return r['x']+r['width']/2+(x-500)*z, r['y']+r['height']/2+(y-340)*z
def tap(x,y): p.mouse.click(*pos(x,y))
def connect(i,j):
    wire(i)
    tap(*centres[j])
def record(repeat):
    do('record')
    assert not p.locator('#vs .vs-feedback').count()
    p.locator('#vsSheets canvas').first.wait_for(timeout=30000)
    assert bool(p.locator('#vs .vs-feedback').count())==repeat
def mount(swap=False):
    do('consent');do('ready');do('ecg');do('ribs')
    for xy in centres: tap(*xy)
    for i in range(10): connect(i,1-i if swap and i<2 else i)
def run():
    p.goto(url,wait_until='load')
    print('avvio',p.evaluate('performance.getEntriesByType("navigation")[0].loadEventEnd'))
    p.locator('#nav [data-v=casi]').click()
    p.locator('#apriVisita').click()
    goto(0)
    snap('01-letto')
    do('q-1');mount(True)
    snap('02-montaggio')
    assert 'invert' not in p.locator('#vs').inner_text().lower()
    record(True)
    snap('03-a')
    do('ecg');connect(0,0);record(False)
    assert p.locator('#vsSheets canvas').count()==2
    snap('04-ab')
    do('save')
    p.locator('#vs .vs-notice').get_by_text('Visita salvata',exact=False).wait_for()
    do('list');goto(0,resume=True);do('fogli')
    assert p.locator('#vsSheets canvas').count()==2
    print('A/B e salvataggio OK')
    if '--esteso' not in sys.argv: return
    do('ecg');connect(4,5);record(True)
    assert p.locator('#vs select[aria-label="Secondo foglio"] option').count()==3
    do('ecg');connect(4,4)
    for i in [4,5]:
        x,y=centres[i]
        p.mouse.move(*pos(x,y));p.mouse.down()
        p.mouse.move(*pos(x,y-64),steps=5);p.mouse.up()
    record(True)
    do('ecg')
    for i in [4,5]:
        x,y=centres[i]
        p.mouse.move(*pos(x,y-64));p.mouse.down()
        p.mouse.move(*pos(x,y),steps=5);p.mouse.up()
    tap(*centres[8]);p.locator('#vsContact').select_option('off');record(True)
    assert 'V5' in p.locator('#vsStage').inner_text()
    do('ecg');p.locator('#vsContact').select_option('debole');record(True)
    do('ecg');p.locator('#vs aside details summary').first.click()
    p.locator('[data-art=rete]').check();connect(4,5);record(True)
    print('C, alte, staccato, debole e combinazione OK')
    do('list');goto(0,2);mount();do('pause')
    x=p.locator('#vsTime').inner_text();p.wait_for_timeout(1200)
    assert p.locator('#vsTime').inner_text()==x
    p.set_viewport_size({'width':844,'height':1194});do('pause');record(False)
    snap('05-verticale')
    do('list');goto(0,1)
    assert 'Collega' in p.locator('#vsStage').inner_text()
    assert not p.locator('.vs-feedback').count()
    do('ecg');connect(0,0);record(False)
    print('Primo corretto, rotazione, pausa, ereditato OK')
    p.set_viewport_size({'width':1366,'height':980})
    do('list');goto(1);mount(True);record(True)
    do('ecg');connect(0,0);record(False)
    snap('06-anomalia')
    print('Patologia A/B OK')
with sync_playwright() as pw:
    gl='--3d' in sys.argv
    args=['--no-sandbox','--disable-gpu-compositing']+(['--enable-unsafe-swiftshader','--use-angle=swiftshader'] if gl else ['--disable-webgl'])
    browser=pw.webkit.launch() if '--webkit' in sys.argv else pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=args)
    print(browser.version)
    p=browser.new_page(viewport={'width':1366,'height':980})
    errors=[]
    p.on('pageerror',lambda e: (errors.append(str(e)),print('ERRORE',e,e.stack[:550])))
    p.set_default_timeout(12000)
    try:
        run()
        assert not errors,errors
    except Exception:
        snap('errore')
        print(p.locator('body').inner_text()[-800:])
        raise
    finally:
        browser.close()
