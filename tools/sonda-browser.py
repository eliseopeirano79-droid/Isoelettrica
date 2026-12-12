"""Due finestre Chromium, trasporto locale. Con --rtc usa WebRTC in due contesti."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import threading,os,sys
rtc='--rtc' in sys.argv
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
out=Path(os.environ.get('OUT','/tmp/sonda'));out.mkdir(exist_ok=True,parents=True)
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:%s/?preview'%server.server_port
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--disable-gpu-compositing','--no-sandbox','--disable-webgl'])
    errors=[]
    local=browser.new_context()
    def device(w,h):
        p=browser.new_page(viewport={'width':w,'height':h}) if rtc else local.new_page()
        p.set_viewport_size({'width':w,'height':h})
        p.on('pageerror',lambda e: (errors.append(str(e)),print(e,e.stack[:250])))
        p.goto(url);p.locator('#nav [data-v=eco]').click()
        p.wait_for_function("window.ISO_ECO?.stato().pronto && window.ISO_ECO.pratica.pose()",timeout=60000)
        p.locator('#ecoRemota').click()
        if not rtc:p.locator('#erDemo input').check()
        return p
    tab=device(1340,1000);phone=device(390,830)
    tab.click('#erHost');phone.click('#erPhone')
    for sender,receiver in ([(tab,phone),(phone,tab)] if rtc else [(tab,phone)]):
        sender.locator('#erWrite textarea').wait_for()
        if rtc:print('Candidati',sender.locator('#erWrite textarea').evaluate("e=>(atob(e.value).match(/a=candidate/g)||[]).length"))
        receiver.fill('#erRead textarea',sender.input_value('#erWrite textarea'))
        receiver.click('#erApply')
    tab.wait_for_timeout(2000)
    for p in (phone,tab):print(p.locator('#erStatus').text_content())
    for p in (phone,tab):
        p.locator('#erAllow').wait_for(timeout=15000)
    assert phone.inner_text('#erVerify strong')==tab.inner_text('#erVerify strong')
    print('Connessi, codici verificati')
    pose='ISO_ECO.pratica.pose()'
    start=tab.evaluate(pose)
    tab.click('#erAllow');phone.click('#erAllow')
    phone.wait_for_timeout(450)
    def orient(alpha):
        phone.evaluate('(alpha)=>window.dispatchEvent(new DeviceOrientationEvent("deviceorientation",{alpha,beta:0,gamma:0}))',alpha)
        phone.wait_for_timeout(140)
    orient(357)
    orient(7)
    print(phone.locator('#erStatus').inner_text(),tab.evaluate(pose+'.base.rot'))
    tab.wait_for_function('(x)=>Math.abs(ISO_ECO.pratica.pose().base.rot-x)<0.2',arg=start['base']['rot']+10,timeout=5000)
    end=tab.evaluate(pose)
    assert start['body']==end['body'] and start['plane']['o']==end['plane']['o']
    print('Orientamento +10°, appoggio invariato')
    phone.screenshot(path=out/'sonda.png')
    phone.click('#erZero');orient(40)
    tab.wait_for_function('(x)=>Math.abs(ISO_ECO.pratica.pose().base.rot-x)<0.2',arg=start['base']['rot'],timeout=5000)
    tab.locator('summary').filter(has_text='Orientamento e profondità').click()
    tab.locator('#ecoRot').focus();tab.locator('#ecoRot').press('ArrowRight')
    tab.wait_for_function("document.querySelector('#ecoRemota').textContent==='Sonda a distanza'")
    phone.locator('#erClose').wait_for(state='hidden')
    assert not errors,errors
    print('Ricalibrazione e ripresa manuale OK')
    browser.close()
server.shutdown()
