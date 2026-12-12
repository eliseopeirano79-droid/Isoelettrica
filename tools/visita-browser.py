"""Eseguire da radice. Richiede Playwright Python con Chromium o WebKit."""
import os, json, threading, time, sys
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
class Handler(SimpleHTTPRequestHandler):
    site=os.environ.get('VISITA_PRECEDENTE','.') if '--aggiorna' in sys.argv else '.'
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=self.site,**kwargs)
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
def do(cmd): p.locator('#vs [data-do="'+cmd+'"]:visible').first.click()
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
def mitral():
    goto(7)
    do('q-1');do('consent');do('ready')
    do('exam');do('measure-polso');do('measure-pa');do('measure-monitor');snap('07-esame')
    do('listen');tap(610,389);do('post-laterale');do('audio');tap(610,389);do('take')
    tap(704,313);do('take');snap('08-ascolto')
    do('ecg');do('ribs')
    for xy in centres: tap(*xy)
    for i in range(10): connect(i,i)
    record(False)
    do('eco')
    p.locator('#vsClipState').get_by_text('Atlante generico',exact=False).wait_for(timeout=90000)
    f=p.frame_locator('#vs iframe')
    f.locator('#ecoTD').click()
    snap('09-obliqua')
    do('frame')
    f.locator('summary').filter(has_text='Orientamento e profondità').click()
    fan=f.locator('#ecoFan')
    fan.focus();fan.press('Home');fan.press('PageUp')
    fan.press('End')
    # Un cursore simmetrico va a zero nel punto medio.
    fan.click(position={'x':fan.bounding_box()['width']/2,'y':fan.bounding_box()['height']/2})
    assert abs(float(fan.input_value()))<1,fan.input_value()
    f.locator('#ecoColor').click()
    f.locator('summary').filter(has_text='Immagine e misure').click()
    f.locator('#ecoCW').click()
    f.locator('#ecoTela').click(position={'x':f.locator('#ecoTela').bounding_box()['width']*.51,'y':f.locator('#ecoTela').bounding_box()['height']*.57})
    f.locator('#ecoPausa').scroll_into_view_if_needed()
    snap('10-centrata')
    do('clip')
    p.locator('#vsClipState').get_by_text('Salvataggio',exact=False).wait_for(timeout=45000)
    do('archive');assert int(p.locator('[data-cine="1"]').get_attribute('max'))>1;snap('11-clip')
    do('restore-1')
    do('probe');tap(584,361)
    p.locator('#vsCoupling img').wait_for()
    snap('11b-appoggio')
    do('eco');do('letto');do('fogli')
    assert p.locator('#vsSheets canvas').count()==1
    do('review')
    p.locator('[data-note="2"]').fill('Insufficienza mitralica da confermare, area del getto non sufficiente')
    do('finish')
    p.locator('#vsStage summary').first.click()
    do('beat-0')
    p.locator('#vsScrub').press('ArrowRight')
    snap('12-battito')
    print('Visita valvolare, sonda, clip, ritorno e battito OK')
    do('list')
    goto(4);do('exam');do('measure-cosc');do('measure-pa')
    do('plan');do('priority-urgent');p.locator('#vsChoice').select_option('stimolazione')
    p.locator('#vsCheck').check();do('decide');do('exam');do('measure-pa')
    assert '115/70' in p.locator('#vs aside').inner_text()
    print('Transizione e rivalutazione OK')

def safety():
    def choose(action):
        p.locator('#vsChoice').select_option(action)
        p.locator('#vsCheck').check()
    def read_lab():
        do('order-k');do('skip')
        return p.locator('#vsStage').inner_text()
    goto(13);do('plan')
    assert '7,4 mmol/L' in read_lab()
    choose('membrana')
    p.fill('#vsK','7,4');p.select_option('#vsUnits','mg/dL');do('decide')
    assert 'unità' in p.locator('#vs .vs-notice').inner_text()
    p.select_option('#vsUnits','mmol/L');do('decide')
    assert 'QRS' not in p.locator('#vs').inner_text()
    assert read_lab().count('7,4 mmol/L')==2
    choose('elettroliti');p.fill('#vsK','7.4');p.select_option('#vsUnits','mmol/L');do('decide')
    assert '5,9' not in p.locator('#vs').inner_text()
    assert '5,9 mmol/L' in read_lab()
    snap('30-prelievi')
    do('list');goto(1);do('exam');do('measure-circ')
    size=p.locator('#vs aside').inner_text()
    p.locator('#vsCuff').select_option(index=0 if '25 cm' in size else 1 if '31 cm' in size else 2)
    do('measure-pa');do('plan')
    choose('nitrato');p.select_option('#vsRisk','reject');do('decide')
    do('exam');do('measure-pa')
    assert '85/55' in p.locator('#vs aside').inner_text()
    do('plan');choose('nitrato');p.select_option('#vsRisk','try');do('decide')
    assert '60/35' not in p.locator('#vs').inner_text()
    do('help');do('exam');do('measure-pa');do('measure-cosc')
    assert '60/35' in p.locator('#vs aside').inner_text()
    do('plan');choose('coronarie');do('decide')
    do('exam');do('measure-pa');do('review');do('finish')
    assert 'controindicato' in p.locator('#vsStage').inner_text()
    print('Unità, tre prelievi, rischio, esito avverso e recupero OK')

def simultaneous():
    goto(7);mount()
    do('eco')
    p.locator('#vsClipState').get_by_text('Atlante generico',exact=False).wait_for(timeout=90000)
    f=p.frame_locator('#vs iframe')
    f.locator('summary').filter(has_text='Orientamento e profondità').click()
    fan=f.locator('#ecoFan')
    fan.click(position={'x':fan.bounding_box()['width']/2,'y':fan.bounding_box()['height']/2})
    assert abs(float(fan.input_value()))<1
    f.locator('summary').filter(has_text='Immagine e misure').click()
    f.locator('#ecoCW').click()
    do('ecg');do('record');do('eco')
    do('clip')
    p.locator('#vsClipState').get_by_text('Salvataggio',exact=False).wait_for(timeout=18000)
    p.locator('#vs nav').get_by_text('Fogli · 1',exact=True).wait_for(timeout=18000)
    do('review');do('finish')
    p.locator('#vsStage summary').first.click()
    do('beat-0')
    scrub=p.locator('#vsScrub')
    # Cerca con la tastiera una posizione coperta dalla clip, poi una esterna.
    scrub.focus();scrub.press('Home')
    for j in range(7):
        if 'Stesso intervallo' in p.locator('#vsEchoBeat').inner_text():break
        scrub.press('PageUp')
    assert 'Stesso intervallo' in p.locator('#vsEchoBeat').inner_text()
    assert p.locator('#vsEchoBeat img').count()==2
    # La riproduzione a metà velocità segue il tempo dell'AudioContext.
    def event(key):
        p.locator('#vsEvents [data-beat="'+key+'"]').click()
        return int(scrub.input_value())
    if int(scrub.input_value())==0:event('next')
    start=event('qrs')
    assert 'attivazione elettrica' in p.inner_text('#vsExplain')
    assert 44<=event('s1')-start<=46 and 'Primo tono' in p.inner_text('#vsExplain')
    assert 174<=event('wrist')-start<=176 and 'Polso radiale' in p.inner_text('#vsExplain')
    assert event('s2')>start+175 and 'Secondo tono' in p.inner_text('#vsExplain')
    event('flow')
    if 'Stesso intervallo' not in p.inner_text('#vsEchoBeat'):
        event('next')
        event('flow')
    assert 'Stesso intervallo' in p.inner_text('#vsEchoBeat')
    print(p.inner_text('#vsEchoBeat'))
    assert 'CW' in p.inner_text('#vsEchoBeat')
    spectrum=p.locator('#vsEchoBeat img').last
    spectrum.evaluate('img=>img.decode()')
    rect=spectrum.bounding_box()
    assert rect['y']+rect['height']<=p.viewport_size['height'],rect
    snap('29-sincrono')
    value=int(scrub.input_value())
    do('slow')
    def clocks():
        return p.evaluate("()=>[performance.now(), +document.querySelector('#vsScrub').value]")
    p.wait_for_function("(x)=>+document.querySelector('#vsScrub').value>x+50",arg=value)
    a=clocks()
    p.wait_for_timeout(1200)
    b=clocks()
    ratio=(b[1]-a[1])/(b[0]-a[0])
    print('Avanzamento del cursore rispetto al tempo reale',round(ratio,3))
    assert .35<ratio<.65
    held=event('s1')
    p.wait_for_timeout(300)
    assert int(scrub.input_value())==held
    assert 'Ascolta' in p.locator('[data-do=slow]').inner_text()
    scrub.press('End')
    assert 'per fase' in p.locator('#vsEchoBeat').inner_text()
    print('ECG, toni e Doppler · intervallo condiviso e confronto per fase OK')

def contours():
    import math
    goto(7);do('consent');do('ready');do('eco')
    p.locator('#vsClipState').get_by_text('Atlante generico',exact=False).wait_for(timeout=90000)
    f=p.frame_locator('#vs iframe')
    def open_details(selector):
        panels=f.locator(selector).evaluate("""e=>{let a=[];while(e=e.parentElement)if(e.tagName==='DETAILS'&&!e.open)a.unshift(e.querySelector('summary').innerText);return a}""")
        for text in panels:
            f.locator('summary').filter(has_text=text).first.click()
    f.locator('#ecoFlussoFisso').click()
    assert f.locator('.eco-fixed img').count()==3
    f.locator('.eco-fixed button').click()
    open_details('#ecoSimInizia')
    for k in ['a4c-d','a2c-d','a2c-s','a4c-s']:
        if f.locator('#ecoVistaAttiva').input_value()!=k[:3]:
            f.locator('#ecoVistaAttiva').select_option(k[:3])
        f.locator('#ecoSimScelta').select_option(k)
        f.locator('#ecoSimInizia').click()
        screen=f.locator('#ecoTela')
        screen.scroll_into_view_if_needed()
        box=screen.bounding_box()
        scale=.7 if k.endswith('s') else 1
        for i in range(13):
            a=math.pi*i/12
            screen.click(position={'x':box['width']*(.50+scale*.045*math.cos(a)),'y':box['height']*(.57-scale*.255*math.sin(a))})
        f.locator('#ecoSimFine').click()
        assert k.upper() in f.locator('#ecoSimRis').inner_text(),(k,box,f.locator('#ecoSimStato').inner_text())
    assert 'FE ' in f.locator('#ecoSimRis').inner_text()
    f.get_by_text('Modifica contorno',exact=True).click()
    for x in [.50,.51]:screen.click(position={'x':box['width']*x,'y':box['height']*.3915})
    f.locator('#ecoSimFine').click()
    do('review');do('finish')
    assert 'frazione di eiezione' in p.locator('#vsStage').inner_text()
    snap('22-simpson')
    print('Tre regolazioni Color, quattro contorni e modifica sul piano originale OK')
def parcours():
    def consult(i):
        goto(i)
        do('q-1');do('exam');do('measure-polso');do('measure-circ')
        size=p.locator('#vs aside').inner_text()
        p.locator('#vsCuff').select_option(index=0 if '25 cm' in size else 1 if '31 cm' in size else 2)
        do('measure-pa');do('measure-ox')
        return p.locator('#vs aside').inner_text()
    def close(hyp,choice='osserva',priority='urgent'):
        do('plan');do('priority-'+priority)
        p.locator('#vsHyp').fill(hyp)
        p.locator('#vsChoice').select_option(choice)
        p.locator('#vsCheck').check();do('decide')
        do('exam');do('measure-polso');do('review');do('finish')
        assert p.locator('#vs .vs-score').count()==7
        if choice=='drenaggio' or hyp.startswith('Versamento'):
            cursor=p.locator('#vsPeriTime')
            cursor.focus();cursor.press('Home')
            texts=[]
            for j in range(1+int(cursor.get_attribute('max'))):
                texts.append(p.locator('#vsPeri').inner_text())
                cursor.press('ArrowRight')
            assert any('Introflessione' in txt for txt in texts)==(choice=='drenaggio')
            p.locator('#vsPeri').scroll_into_view_if_needed()
            snap('28-'+choice)
        do('list')
    p.locator('#vsMode').select_option(index=2)
    assert 'mmHg' in consult(2)
    do('letto');mount();record(False)
    do('ecg')
    p.locator('#vs aside summary').filter(has_text='Acquisizioni aggiuntive').click()
    do('extra-posteriori')
    for x in [220,334,412]:tap(x,392)
    do('extend')
    assert not p.locator('.vs-feedback').count()
    p.locator('#vsAdded canvas').first.wait_for(timeout=25000)
    assert p.locator('#vsAdded canvas').count()==2
    assert 'Proiezioni sintetiche' in p.locator('#vsStage').inner_text()
    assert not p.locator('.vs-feedback').count()
    snap('25-posteriori')
    close('Possibile infarto posteriore, estensione da verificare','coronarie')
    print('Posteriori dal vettore originale e confronto OK')
    assert 'Irregolare' in consult(3)
    do('measure-monitor');do('listen');tap(610,390);do('take')
    do('count')
    p.locator('#vsStage').get_by_text('Gli stessi dieci secondi',exact=True).wait_for(timeout=24000)
    print(p.locator('#vsStage p').last.inner_text())
    snap('24-simultaneo')
    close('Fibrillazione atriale da verificare','frequenza','early')
    print('Ritmo irregolare OK')
    for i in [5,8,6]:
        x=consult(i)
        assert 'mmHg' in x
        if i==6:
            do('listen')
            for pos_ in [(450,195),(426,70)]:tap(*pos_);do('take')
        do('eco')
        p.locator('#vsClipState').get_by_text('Atlante generico',exact=False).wait_for(timeout=90000)
        f=p.frame_locator('#vs iframe')
        assert not f.locator('#ecoValuta').is_visible()
        assert not f.locator('#ecoValv').is_visible()
        f.locator('#ecoTD').click();do('frame')
        if i in (5,8):
            do('clip')
            p.locator('#vsClipState').get_by_text('Salvataggio',exact=False).wait_for(timeout=45000)
        if i==6:
            f.locator('summary').filter(has_text='Orientamento e profondità').click()
            fan=f.locator('#ecoFan')
            fan.click(position={'x':fan.bounding_box()['width']/2,'y':fan.bounding_box()['height']/2})
            f.locator('summary').filter(has_text='Immagine e misure').click()
            f.locator('#ecoCW').click()
            for j in range(2):
                if j:
                    cv=f.locator('#ecoTela')
                    cv.click(position={'x':cv.bounding_box()['width']*.75,'y':cv.bounding_box()['height']*.57})
                do('clip')
                p.locator('#vsClipState').get_by_text('Salvataggio',exact=False).wait_for(timeout=45000)
            do('archive')
            assert p.locator('[data-cine]').count()==3
            for el in p.locator('[data-cine]').all():el.press('End')
            print('Confronto',p.locator('#vsStage').inner_text()[:620]);snap('20-doppler')
        do('letto')
        close(['Tamponamento','Versamento, da confermare','Stenosi aortica'][[5,8,6].index(i)],'drenaggio' if i==5 else 'specialista','urgent' if i==5 else 'early')
        print('Revisione OSCE',i,'OK')
    assert 'Nessuna onda pulsatile' in consult(28)
    do('measure-cosc');do('measure-resp');do('measure-monitor');do('help')
    snap('21-polso')
    close('Attività elettrica senza polso','compressioni')
    print('PEA OK')
def manual():
    def hand(x,y):
        r=p.locator('#vs .vs-map').bounding_box()
        z=min(r['width']/620,r['height']/680)
        return r['x']+r['width']/2+(x-500)*z, r['y']+r['height']/2+(y-340)*z
    def read(x,y):
        p.mouse.click(*hand(x,y));do('sample')
        return p.locator('#vsReading').inner_text()
    goto(0)
    do('consent');do('exam');do('measure-circ');do('arm')
    assert 'non attendibile' in read(490,300)
    p.mouse.move(*hand(490,300));p.mouse.down()
    p.mouse.move(*hand(492,125),steps=8);p.mouse.up();do('sample')
    assert 'mmHg' in p.locator('#vsReading').inner_text()
    do('hand-ox')
    assert 'non attendibile' in read(490,275)
    assert '%' in read(508,613)
    do('hand-polso')
    assert 'Regolare' in read(465,410)
    snap('23-braccio')
    do('side-sx')
    assert 'non attendibile' in read(465,410)
    assert 'Regolare' in read(535,411)
    do('list');goto(28)
    do('exam');do('arm');do('hand-ox')
    assert 'Nessuna onda' in read(508,613)
    do('letto');do('ready');do('ecg');do('record');do('help')
    do('plan');p.locator('#vsChoice').select_option('compressioni');do('decide')
    do('review')
    assert 'Registrazione interrotta' in p.locator('#vs aside').inner_text()
    assert 'Fogli · 0' in p.locator('#vs nav').inner_text()
    print('Bracciale, dito e polso sui due lati, aiuto e decisione durante ECG OK')
def people():
    import time
    times={}
    for i in [0,5,28]:
        goto(i)
        do('cam-head')
        cv=p.locator('#vsPatient canvas').first
        cv.wait_for()
        p.wait_for_timeout(1750)
        box=cv.bounding_box()
        box['height']-=72
        t=time.perf_counter()
        samples=[]
        while time.perf_counter()-t<10:
            samples.append(round(time.perf_counter()-t,3))
            p.screenshot(clip=box,path=out/('p%d-%02d.jpg'%(i,len(samples))),quality=86)
            p.wait_for_timeout(240)
        times[i]=samples
        print(i,len(samples),'fotogrammi')
        do('list')
    (out/'tempi.json').write_text(json.dumps(times))

def tablet():
    """Input di piattaforma emulato, senza modifiche allo stato di visita."""
    touch=p.touchscreen.tap
    session=None if '--webkit' in sys.argv else p.context.new_cdp_session(p)
    def press(cmd):
        p.locator('#vs [data-do="'+cmd+'"]:visible').first.tap()
    def pen(start,end):
        def event(kind,xy):
            session.send('Input.dispatchMouseEvent',dict(
                type=kind, x=xy[0], y=xy[1], button='left', pointerType='pen',
                buttons=0 if kind=='mouseReleased' else 1,
                clickCount=0 if kind=='mouseMoved' else 1, force=0 if kind=='mouseReleased' else .45))
        event('mousePressed',start)
        for k in range(1,11):
            event('mouseMoved',[a+(b-a)*k/10 for a,b in zip(start,end)])
        event('mouseReleased',end)
    def place(a,b):
        if session:pen(pos(*a),pos(*b))
        else:
            touch(*pos(*a))
            press('move')
            touch(*pos(*b))
    def sheet(fault):
        press('record')
        assert not p.locator('#vs .vs-feedback').count()
        p.locator('#vsSheets canvas').first.wait_for(timeout=30000)
        assert bool(p.locator('#vs .vs-feedback').count())==fault
    press('start-0')
    p.locator('#vsPatient').wait_for(state='attached')
    for cmd in ['consent','ready','ecg','ribs']:press(cmd)
    for xy in centres:touch(*pos(*xy))
    p.locator('[data-do=wire-clear]').get_by_text('10/10',exact=False).wait_for()
    for i,xy in enumerate(centres):
        button=p.locator('#vs [data-wire="'+str(i)+'"]')
        if i==4 and session:
            button.scroll_into_view_if_needed()
            r=button.bounding_box()
            pen((r['x']+r['width']/2,r['y']+r['height']/2),pos(*xy))
        else:
            button.tap()
            touch(*pos(*xy))
        assert '●' in button.inner_text(),i
    upper=(450,261)
    place(centres[4],upper)
    p.set_viewport_size({'width':1024,'height':1366})
    snap('31-verticale')
    assert not p.locator('#vs .vs-feedback').count()
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    sheet(True)
    press('ecg')
    place(upper,centres[4])
    p.set_viewport_size({'width':1366,'height':1024})
    snap('32-orizzontale')
    sheet(False)
    assert p.locator('#vsSheets canvas').count()==2
    if session:
        with p.expect_download() as downloaded:press('json')
        data=json.loads(Path(downloaded.value.path()).read_text())
        for rec,y in zip(data['records'],[261,325]):
            pad=rec['pads'][4]
            assert pad['pen'] and abs(pad['y']-y)<4 and pad['wire']==4,pad
        assert len(data['records'])==2
    print('Penna CDP e tocco' if session else 'Tocco WebKit','· V1 alta, rotazione e correzione A/B OK')

def spatial():
    goto(0)
    if '--light' in sys.argv:
        print('leggera · 20 rAF · fps e heap',p.evaluate('''async()=>{let t=performance.now();for(let i=0;i<20;i++)await new Promise(r=>requestAnimationFrame(r));return [20000/(performance.now()-t),performance.memory.usedJSHeapSize]}'''))
    do('cam-head');snap('volto-0')
    do('consent');do('ready');do('ecg');do('spatial')
    canvas=p.locator('#vsPatient canvas').first
    p.wait_for_timeout(2100)
    r=canvas.bounding_box()
    p.mouse.click(r['x']+r['width']*.50,r['y']+r['height']*.43)
    p.locator('[data-do=wire-clear]').get_by_text('1/10',exact=False).wait_for()
    snap('17-3d')
    do('spatial')
    assert p.locator('.vs-map circle').count()>=2
    snap('18-punto')
    do('listen');do('scope')
    p.wait_for_timeout(650)
    p.mouse.click(r['x']+r['width']*.52,r['y']+r['height']*.40)
    p.locator('#vsIntensity').get_by_text('Toni',exact=False).wait_for(timeout=10000)
    do('take');snap('26-ascolto-3d')
    do('post-laterale');snap('27-laterale')
    do('list')
    for i in [1,2,3,4,5,7,14]:
        goto(i)
        do('cam-head')
        snap('volto-'+str(i))
        do('list')
    print('Tocco 3D, ritorno mappa e identità OK')
def duty():
    p.locator('#vsMode').select_option(index=2)
    p.locator('summary').filter(has_text='Turno di guardia').last.click()
    do('turn')
    do('call-4');p.locator('#vs aside summary').first.click();do('q-7')
    do('plan');do('priority-urgent');do('order-consult');do('list')
    assert '1 in attesa' in p.locator('.vs-study').inner_text()
    do('call-0');do('q-0');do('list');do('call-4');do('plan')
    assert 'Consulto' in p.locator('#vsStage').inner_text()
    do('review')
    for i,v in enumerate(['Sincope','Testimone presente','Origine da definire','Monitoraggio']):
        p.locator('[data-note="'+str(i)+'"]').fill(v)
    do('finish');do('list')
    assert 'Consegna' in p.locator('.vs-study').inner_text()
    p.locator('.vs-study summary').filter(has_text='Due pazienti').click()
    do('reveal');assert not p.locator('#vsClues').is_visible()
    p.locator('#vsDifference').fill('Durata, esordio e riproducibilità alla palpazione')
    do('reveal');assert p.locator('#vsClues').is_visible()
    snap('19-turno')
    print('Turno e confronto OK')
def upgrade():
    assert Handler.site!='.', 'Indicare una versione precedente in VISITA_PRECEDENTE'
    previous=json.loads((Path(Handler.site)/'package.json').read_text())['version']
    current=json.loads(Path('package.json').read_text())['version']
    assert previous!=current
    p.wait_for_function("!!navigator.serviceWorker.controller",timeout=60000)
    assert 'isoelettrica-v'+previous in p.evaluate('caches.keys()')
    goto(0);mount(True);record(True)
    do('save')
    p.locator('#vs .vs-notice').get_by_text('Visita salvata',exact=False).wait_for()
    Handler.site='.'
    p.locator('#credit').click()
    p.locator('#updGo').wait_for(timeout=90000)
    with p.expect_navigation(wait_until='load',timeout=40000):
        p.locator('#updGo').click()
    cache=p.evaluate('caches.keys()')
    assert 'isoelettrica-v'+current in cache and 'isoelettrica-v'+previous not in cache
    p.context.set_offline(True)
    p.reload(wait_until='load')
    p.locator('#nav [data-v=casi]').click()
    p.locator('#apriVisita').click()
    goto(0,resume=True);do('fogli')
    p.locator('#vsSheets canvas').first.wait_for()
    assert p.locator('.vs-feedback').count()
    do('ecg');connect(0,0);record(False)
    assert p.locator('#vsSheets canvas').count()==2
    print(f'Aggiornamento esplicito {previous} → {current}, foglio A conservato, correzione B offline OK')
def offline():
    p.wait_for_function("!!navigator.serviceWorker.controller",timeout=60000)
    print('cache',p.evaluate('caches.keys()'))
    p.context.set_offline(True)
    p.reload(wait_until='load')
    p.emulate_media(reduced_motion='reduce',color_scheme='light')
    p.locator('#themeBtn').click()
    p.set_viewport_size({'width':393,'height':852})
    p.locator('#nav [data-v=casi]').click()
    p.locator('#apriVisita').click()
    goto(0);snap('13-telefono')
    mount(True);snap('14-telefono')
    p.set_viewport_size({'width':680,'height':1024})
    snap('15-split')
    record(True)
    do('list');goto(0,resume=True);do('fogli')
    assert p.locator('#vsSheets canvas').count()==1
    do('eco')
    p.locator('#vsClipState').get_by_text('Atlante generico',exact=False).wait_for(timeout=90000)
    snap('16-offline')
    do('letto');do('list')
    for i in [3,4,5,6,7,8]:
        goto(i);do('list')
    print('Offline, schermi stretti e riaperture OK')
def run():
    p.goto(url,wait_until='load')
    print('avvio',p.evaluate('performance.getEntriesByType("navigation")[0].loadEventEnd'))
    if '--offline' in sys.argv:return offline()
    p.locator('#nav [data-v=casi]').click()
    p.locator('#apriVisita').click()
    if '--aggiorna' in sys.argv:return upgrade()
    if '--light' in sys.argv:p.locator('#vsLite').check()
    if '--sicurezza' in sys.argv:return safety()
    if '--sincrono' in sys.argv:return simultaneous()
    if '--simpson' in sys.argv:return contours()
    if '--percorsi' in sys.argv:return parcours()
    if '--tablet' in sys.argv:return tablet()
    if '--manuale' in sys.argv:return manual()
    if '--persone' in sys.argv:return people()
    if '--spatial' in sys.argv:return spatial()
    if '--turno' in sys.argv:return duty()
    if '--valvola' in sys.argv:return mitral()
    goto(0)
    snap('01-letto')
    if gl:
        print('20 rAF · fps e heap',p.evaluate('''async()=>{let t=performance.now();for(let i=0;i<20;i++)await new Promise(r=>requestAnimationFrame(r));return [20000/(performance.now()-t),performance.memory.usedJSHeapSize]}'''))
    do('q-1');mount(True)
    do('standard')
    assert 'RA' in p.locator('#vs .vs-map text').all_text_contents()
    do('standard')
    assert 'RA' not in p.locator('#vs .vs-map text').all_text_contents()
    snap('02-montaggio')
    assert 'invert' not in p.locator('#vs').inner_text().lower()
    if gl:
        do('letto');do('cam-spine02');snap('02b-torace')
        do('ecg')
    record(True)
    snap('03-a')
    do('ecg');connect(0,0);record(False)
    assert p.locator('#vsSheets canvas').count()==2
    snap('04-ab')
    if '--esteso' in sys.argv:
        p.locator('#vs [data-sheet=over]').click()
        p.locator('#vs select[aria-label=Zoom]').select_option('2')
        p.locator('#vs select[aria-label=Guadagno]').select_option('5')
        p.locator('#vs select[aria-label=Velocità]').select_option('50')
        for xx in [150,254]:p.locator('#vsSheets canvas').first.click(position={'x':xx,'y':145})
        assert 'Δt' in p.locator('.vs-meas').inner_text()
        snap('04b-compasso')
    do('save')
    p.locator('#vs .vs-notice').get_by_text('Visita salvata',exact=False).wait_for()
    do('list');goto(0,resume=True);do('fogli')
    assert p.locator('#vsSheets canvas').count()==2
    print('A/B e salvataggio OK')
    if gl:
        do('letto')
        canvas=p.locator('#vsPatient canvas').first
        canvas.evaluate("c=>(c.getContext('webgl2')||c.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext()")
        p.locator('#vsPatient svg').wait_for()
        do('ecg')
        assert p.locator('#vs .vs-map circle').count()>=20
        print('Perdita WebGL, ritorno 2D OK')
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
    do('review');do('finish')
    p.locator('#vsStage summary').first.click()
    p.locator('#vsStage summary').filter(has_text='Verifica i singoli').first.click()
    p.locator('.vs-reperes').first.scroll_into_view_if_needed()
    snap('06b-revisione')
    do('rebuild-0')
    assert 'Ricostruzione didattica' in p.locator('#vsStage').inner_text()
    print('Patologia A/B, debrief e ricostruzione OK')
with sync_playwright() as pw:
    gl='--3d' in sys.argv
    args=['--no-sandbox','--disable-gpu-compositing']+(['--enable-unsafe-swiftshader','--use-angle=swiftshader'] if gl else ['--disable-webgl'])
    browser=pw.webkit.launch() if '--webkit' in sys.argv else pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=args)
    print(browser.version)
    is_tablet='--tablet' in sys.argv
    p=browser.new_page(viewport={'width':1366,'height':1024 if is_tablet else 980},
        has_touch=is_tablet,is_mobile=is_tablet,device_scale_factor=2 if is_tablet else 1)
    errors=[]
    p.on('pageerror',lambda e: (errors.append(str(e)),print('ERRORE',e,e.stack[:550])))
    p.set_default_timeout(40000 if gl else 12000)
    try:
        run()
        assert not errors,errors
    except Exception:
        snap('errore')
        print(p.locator('body').inner_text()[-800:])
        raise
    finally:
        browser.close()
