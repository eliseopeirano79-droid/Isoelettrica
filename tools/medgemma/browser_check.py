from playwright.sync_api import sync_playwright
import argparse, os, threading
from pathlib import Path
parser=argparse.ArgumentParser(description="Verifica nel browser la PWA, il lettore PDF locale e, se fornito, il bundle di embedding.")
parser.add_argument("browser",choices=["chromium","webkit"]);parser.add_argument("--embedding",type=Path)
parser.add_argument("--chat",type=Path);parser.add_argument("--window",choices=["2048","4096","8192"],default="8192");parser.add_argument("--backend",choices=["gpu","cpu"],default="gpu");parser.add_argument("--screenshot",type=Path);args=parser.parse_args()
root=Path(__file__).resolve().parents[2]
from http.server import ThreadingHTTPServer
import serve
srv=ThreadingHTTPServer(('127.0.0.1',0),serve.Handler)
srv.hosts={'127.0.0.1:'+str(srv.server_port)};srv.token='fixture';srv.scheme='http'
srv.runtime_port=9379;srv.generation=threading.Lock()
threading.Thread(target=srv.serve_forever,daemon=True).start()
base='http://127.0.0.1:'+str(srv.server_port)
kind=args.browser
with sync_playwright() as p:
    if kind=='webkit': b=p.webkit.launch()
    else: b=p.chromium.launch(executable_path=os.getenv('ISO_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    c=b.new_context(viewport={'width':1194,'height':834},has_touch=True)
    page=c.new_page();errors=[];external=[]
    if (args.embedding or args.chat) and kind=='chromium':
        # Il profilo effimero di Playwright ha una quota ridotta rispetto a un profilo PWA persistente.
        c.new_cdp_session(page).send('Storage.overrideQuotaForOrigin',{'origin':base,'quotaSize':8*1024**3})
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('request',lambda r: external.append(r.url) if not r.url.startswith((base,'data:','blob:')) else None)
    page.goto(base+'/',wait_until='load')
    page.evaluate('navigator.serviceWorker.ready');page.wait_for_function('!!navigator.serviceWorker.controller',timeout=40000)
    page.reload(wait_until='load')
    page.wait_for_function("document.querySelector('#medicalPanel')")
    page.locator('#medicalTutor').click()
    page.locator('#medicalFacts summary').click()
    page.wait_for_function("document.querySelector('#medicalFacts pre').textContent.includes('intervalli')")
    print('ECG',page.locator('#medicalFacts pre').inner_text()[:100],flush=True)
    page.locator('#medicalQuestion').fill('Spiegami il PR')
    page.locator('#medicalClose').click();page.locator('#medicalTutor').click()
    assert page.locator('#medicalQuestion').input_value()=='Spiegami il PR'
    page.locator('#nav [data-v=eco]').click()
    page.wait_for_function("window.ISO_ECO?.contestoTutor()?.pronto",timeout=60000)
    print('Eco',page.evaluate("(()=>{const e=ISO_ECO.contestoTutor();return [e.vistaBersaglio,e.vistaOttenuta,e.struttureVisibili,e.simpson]})()"),flush=True)
    page.evaluate("document.querySelector('#ecoAllena').click()")
    page.wait_for_function("ISO_ECO.contestoTutor().allineata===false")
    print('Sonda fuori asse',page.evaluate("ISO_ECO.contestoTutor().guida"),flush=True)
    page.locator('#nav [data-v=trace]').click()
    page.evaluate("navigator.serviceWorker.ready")
    page.wait_for_function("!!navigator.serviceWorker.controller",timeout=40000)
    page.locator('#medicalConfig summary').click()
    print('Capabilities',page.evaluate("async()=>({webgpu:!!(await navigator.gpu?.requestAdapter()),opfs:!!navigator.storage?.getDirectory,sw:!!navigator.serviceWorker.controller})"),flush=True)
    page.locator('#medicalAssets').click()
    page.wait_for_function("!document.querySelector('#medicalStop').disabled || document.querySelector('#medicalStatus').textContent.includes('offline')")
    page.wait_for_function("document.querySelector('#medicalStop').disabled",timeout=150000)
    print('SDK',page.locator('#medicalStatus').inner_text(),flush=True)
    page.locator('#medicalLibrary summary').click();page.locator('#medicalPdf').click()
    page.wait_for_function("document.querySelector('#medicalStop').disabled",timeout=90000)
    from reportlab.pdfgen.canvas import Canvas
    from io import BytesIO
    out=BytesIO();pdf=Canvas(out);pdf.drawString(40,700,'Stenosi aortica: passaggio di prova A.');pdf.showPage();pdf.drawString(40,700,'Pressione ventricolare e gradiente: passaggio di prova B.');pdf.save()
    page.locator('#medicalDocument').set_input_files({'name':'test.pdf','mimeType':'application/pdf','buffer':out.getvalue()})
    page.wait_for_function("document.querySelector('#medicalStop').disabled",timeout=30000)
    print('PDF',page.locator('#medicalStatus').inner_text(),page.locator('#medicalDocs').inner_text(),flush=True)
    hits=page.evaluate("async()=>{const {MedicalKnowledgeBase}=await import('./medical-ai/knowledge.mjs');return (await new MedicalKnowledgeBase({}).search('gradiente')).map(r=>[r.tag,r.loc,r.text])}")
    assert hits and hits[0][1].startswith('p. 2'), hits
    print('RAG',hits,flush=True)
    proof=page.evaluate("""async()=>{
      const {MedicalKnowledgeBase}=await import('./medical-ai/knowledge.mjs'), kb=new MedicalKnowledgeBase({});
      const opts={signal:new AbortController().signal};
      const make=text=>new File(['# Capitolo'+String.fromCharCode(10)+text],'versione.md',{type:'text/markdown'});
      const a=await kb.import(make('riscontroprima'), 'Fisiologia',opts);
      const b=await kb.import(make('riscontrodopo'), 'Fisiologia',opts);
      const old=(await kb.search('riscontroprima')).filter(h=>h.doc===a.id).length;
      const revised=(await kb.search('riscontrodopo')).find(h=>h.doc===b.id)?.revision;
      await kb.delete(b.id);
      const erased=(await kb.search('riscontrodopo')).filter(h=>h.doc===b.id).length;
      return a.revision!==b.revision && !old && revised===b.revision && !erased;
    }""")
    assert proof
    page.locator('#medicalConfig summary').click();page.locator('#medicalLibrary summary').click();page.locator('#medicalFacts summary').click()
    page.set_viewport_size({'width':650,'height':850})
    if args.screenshot:page.screenshot(path=str(args.screenshot))
    # Spegnendo il server verifichiamo la cache anche in WebKitGTK, dove l'emulazione offline
    # di Playwright può abortire la navigazione prima che il Service Worker riceva la richiesta.
    online_error_count=len(errors)
    srv.shutdown();srv.server_close()
    if kind=='chromium':c.set_offline(True)
    page.reload(wait_until='load');page.locator('#medicalTutor').click();page.locator('#medicalFacts summary').click()
    page.wait_for_function("document.querySelector('#medicalFacts pre').textContent.includes('intervalli')")
    print('Offline shell',{'errori':errors[:4],'external':external[:5]},flush=True)
    unexpected=[]
    for i,error in enumerate(errors):
        if error=='ResizeObserver loop completed with undelivered notifications.':continue
        if kind=='webkit' and i>=online_error_count and error.endswith('/sw.js due to access control checks.'):continue
        unexpected.append(error)
    assert not unexpected and not external, (unexpected,external)
    if args.embedding:
        page.locator('#medicalConfig summary').click();page.locator('#medicalKind').select_option('embedding')
        page.locator('#medicalWeights').set_input_files(str(args.embedding.resolve()),timeout=180000)
        page.wait_for_function("document.querySelector('#medicalStop').disabled",timeout=210000)
        print('Pesi su disco',page.locator('#medicalStatus').inner_text(),flush=True)
        result=page.evaluate("""async device=>{
          const {WebRuntime}=await import('./medical-ai/runtime.mjs'), engine=new WebRuntime(stage=>console.info(stage),device);
          try{
            const [vector]=await engine.embed(['task: search query | text: anatomia del ventricolo'],AbortSignal.timeout(240000));
            const {MedicalKnowledgeBase}=await import('./medical-ai/knowledge.mjs'), kb=new MedicalKnowledgeBase(engine);
            const opts={signal:AbortSignal.timeout(240000),semantic:true};
            const doc=await kb.import(new File(['Il ventricolo sinistro espelle sangue attraverso la valvola aortica.'],'cardio.txt'),'Cardiologia',opts);
            const hits=await kb.search('Ventricolo e valvola aortica',opts);
            return {dimensioni:vector.length,norma:Math.sqrt(Array.from(vector).reduce((s,x)=>s+x*x,0)),
              indice:doc.rows[0].vector.length,fonte:hits[0]?.doc,posizione:hits[0]?.loc};
          }finally{engine.unload();}
        }""",args.backend)
        print('Embedding offline',result,flush=True)
        assert result['dimensioni']>1 and abs(result['norma']-1)<.01
        assert result['indice']==result['dimensioni'] and result['fonte']=='Cardiologia/cardio.txt'
    if args.chat:
        if not page.locator('#medicalConfig').evaluate('(e)=>e.open'):
            page.locator('#medicalConfig summary').click()
        page.locator('#medicalKind').select_option('chat')
        page.locator('#medicalBackend').select_option(args.backend)
        page.locator('#medicalWindow').select_option(args.window)
        page.locator('#medicalWeights').set_input_files(str(args.chat.resolve()),timeout=180000)
        page.wait_for_function("document.querySelector('#medicalStop').disabled",timeout=300000)
        page.locator('#medicalProbe').click()
        page.wait_for_function("document.querySelector('#medicalStop').disabled",timeout=300000)
        status=page.locator('#medicalStatus').inner_text();print('Generazione di prova',status,flush=True)
        assert 'Generazione riuscita' in status
        page.locator('#medicalConfig summary').click()
        page.locator('#medicalMode').select_option('ripasso');page.locator('#medicalTokens').evaluate("(e)=>{e.value='256'}")
        page.locator('#medicalQuestion').fill('Spiega la sigla ECG in una frase.')
        page.locator('#medicalPanel form button[type=submit]').click()
        page.wait_for_function("document.querySelector('#medicalStop').disabled",timeout=300000)
        result=page.locator('#medicalReply .answer')
        assert result.count()==1 and result.inner_text().strip(), page.locator('#medicalStatus').inner_text()
        print('Turno salvato',page.locator('#medicalReply article small').inner_text(),flush=True)
    b.close()
