// Database circoscritto al tutor. Gli operatori IndexedDB risolvono dopo il commit.
let opened;
function open() {
  if (!opened) opened = new Promise((resolve,reject) => {
    const req=indexedDB.open('isoelettrica-medical-ai-v1',1);
    req.onupgradeneeded=()=>{ for(const name of ['models','documents','turns']) req.result.createObjectStore(name); };
    req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();opened=null;};resolve(req.result);};
    req.onerror=()=>{opened=null;reject(req.error);};
  });
  return opened;
}
export async function transact(store,mode,operation) {
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(store,mode), req=operation(tx.objectStore(store));
    tx.oncomplete=()=>resolve(req?.result); tx.onabort=()=>reject(tx.error || Error('Scrittura locale interrotta.'));
    tx.onerror=()=>reject(tx.error);
  });
}
export const get=(store,key)=>transact(store,'readonly',s=>s.get(key));
export const all=store=>transact(store,'readonly',s=>s.getAll());
export const put=(store,key,value)=>transact(store,'readwrite',s=>s.put(value,key));
export const remove=(store,key)=>transact(store,'readwrite',s=>s.delete(key));
export const clear=store=>transact(store,'readwrite',s=>s.clear());

export const MODELS={
  chat:{repo:'litert-community/medgemma-2-e4b-it-litert-lm',rev:'077ef7b1dcf9f25bc846966d45fbe7f9264a3ddc',name:'medgemma-2-e4b-it.litertlm',size:4692606976},
  embedding:{repo:'litert-community/embeddinggemma-2-740m-litert-lm',rev:'2a07a3036a2c4838825dfcb549020ff46163f04f',name:'embeddinggemma-2-740m.litertlm',size:484622336}
};
const base=new URL('./',import.meta.url);
export const vendorCache='iso-medical-assets-1';
let manifest;
export async function assets(group){
  manifest ??= fetch(new URL('assets.json',base)).then(r=>{if(!r.ok)throw Error('Manifest dei componenti assente.');return r.json();}).catch(e=>{manifest=null;throw e;});
  return (await manifest)[group];
}
export async function assetsReady(group) {
  if(!globalThis.caches || !navigator.serviceWorker?.controller)return false;
  const c=await caches.open(vendorCache);
  for(const a of await assets(group))if(!await c.match(new URL(a.local,base)))return false;
  return true;
}
export async function installAssets(group,signal,progress) {
  if(!navigator.serviceWorker?.controller)throw Error('Apri la PWA via HTTPS o localhost e ricarica dopo l’installazione della shell.');
  const c=await caches.open(vendorCache), rows=await assets(group);
  let count=0;
  for(const a of rows){
    signal.throwIfAborted(); const url=new URL(a.local,base);
    if(!await c.match(url)){
      let r=await fetch(url,{cache:'no-store',signal});
      if(!r.ok)r=await fetch(a.url,{credentials:'omit',referrerPolicy:'no-referrer',signal});
      if(!r.ok)throw Error('Componente indisponibile: '+a.local);
      const bytes=await r.arrayBuffer();
      const digest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
      if(bytes.byteLength!==a.size || digest!==a.sha256)throw Error('Integrità del componente non verificata: '+a.local);
      await c.put(url,new Response(bytes,{headers:{'Content-Type':a.local.endsWith('.wasm')?'application/wasm':'text/javascript'}}));
    }
    progress?.(++count,rows.length);
  }
}
function hex(bytes){return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');}
const directory=async()=> (await navigator.storage.getDirectory()).getDirectoryHandle('iso-medical-models',{create:true});
export async function modelFile(meta){return meta.blob || (await (await (await directory()).getFileHandle(meta.file)).getFile());}
async function forget(meta){if(meta?.file)await directory().then(dir=>dir.removeEntry(meta.file)).catch(()=>{});}
async function replaceModel(kind,next){
  let old;
  await transact('models','readwrite',s=>{
    const req=s.get(kind);req.onsuccess=()=>{old=req.result;if(next)s.put(next,kind);else s.delete(kind);};return req;
  });
  await forget(old);
}
export const deleteModel=kind=>replaceModel(kind,null);
export async function installModel(kind,{file,token,signal,progress}) {
  const spec=MODELS[kind];
  if(!spec)throw Error('Modello sconosciuto.');
  if(file && !file.name.toLowerCase().endsWith('.litertlm'))throw Error('Seleziona un bundle .litertlm.');
  const size=file?.size ?? spec.size;
  if(!size)throw Error('File vuoto.');
  const space=await navigator.storage?.estimate?.();
  if(space?.quota && space.quota-space.usage<size)throw Error('Spazio insufficiente per una copia completa del modello.');
  await navigator.storage?.persist?.().catch(()=>{});
  const headers=token?{Authorization:'Bearer '+token}:{};
  const options={signal,headers,credentials:'omit',referrerPolicy:'no-referrer'};
  let input=file?.stream(), expected;
  if(!file){
    const info=await fetch('https://huggingface.co/api/models/'+spec.repo+'/tree/'+spec.rev,options);
    if(!info.ok)throw Error('Accesso Hugging Face negato. Verifica licenza e token di sola lettura.');
    const entry=(await info.json()).find(v=>v.path===spec.name);
    expected=entry?.lfs?.oid;
    if(entry?.size!==size || !/^[a-f0-9]{64}$/.test(expected||''))throw Error('Hugging Face non ha fornito l’impronta ufficiale. Controlla l’accesso oppure importa il file già scaricato.');
    const r=await fetch('https://huggingface.co/'+spec.repo+'/resolve/'+spec.rev+'/'+spec.name,options);
    if(!r.ok || !r.body)throw Error('Download non riuscito (HTTP '+r.status+').');
    input=r.body;
  }
  const {sha256}=await import('./sdk-bundle.mjs'), hash=sha256.create(), id=crypto.randomUUID();
  let dir,writer,accepted=false,done=0;
  const reader=input.getReader();
  try{
    if(navigator.storage?.getDirectory){
      dir=await directory();const h=await dir.getFileHandle(id,{create:true});
      if(h.createWritable)writer=await h.createWritable();
    }
    if(!writer && !file)throw Error('Questo browser richiede l’importazione da File.');
    while(true){
      signal.throwIfAborted();const {value,done:end}=await reader.read();if(end)break;
      done+=value.byteLength;if(done>size)throw Error('Dimensione del modello inattesa.');
      hash.update(value);if(writer)await writer.write(value);progress?.(done,size);
    }
    const digest=hex(hash.digest());
    if(done!==size || (expected && digest!==expected))throw Error('Download incompleto o impronta SHA-256 diversa.');
    if(writer)await writer.close();
    signal.throwIfAborted();
    const meta={name:file?.name||spec.name,size,sha256:digest,official:!!expected,rev:expected?spec.rev:null,...(writer?{file:id}:{blob:file})};
    await replaceModel(kind,meta);accepted=true;return meta;
  }finally{
    await reader.cancel().catch(()=>{});
    if(!accepted && writer)await writer.abort().catch(()=>{});
    if(dir && (!accepted || !writer))await dir.removeEntry(id).catch(()=>{});
  }
}
