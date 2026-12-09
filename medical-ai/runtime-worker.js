/* Worker classico: il loader LiteRT ufficiale può usare importScripts. */
let loaded, sdk, current, identity;
async function engineFor(kind,device,windowTokens) {
  const {get,modelFile,assets}=await import('./storage.mjs');
  const meta=await get('models',kind);
  if(!meta)throw Error('Installa il modello in Impostazioni.');
  const key=kind+'/'+device+'/'+windowTokens+'/'+meta.sha256;
  if(identity===key && current)return {engine:current,meta};
  if(current){await current.delete();current=null;identity=null;}
  sdk ??= await import('./sdk-bundle.mjs');
  const first=(await assets('litert'))[0];
  const dir=new URL('./'+first.local.slice(0,first.local.lastIndexOf('/')+1),self.location.href);
  self.postMessage({stage:'Avvio di LiteRT-LM…'});
  loaded ??= sdk.loadLiteRtLm(dir.href).catch(e=>{loaded=null;throw e;});
  await loaded;
  self.postMessage({stage:'LiteRT-LM pronto. Caricamento dei pesi…'});
  const file=await modelFile(meta);
  const backend=device==='cpu'?sdk.Backend.CPU:sdk.Backend.GPU;
  current=kind==='chat'?await sdk.Engine.create({model:file,backend,mainExecutorSettings:{maxNumTokens:windowTokens}}):
    await sdk.EmbeddingEngine.create({model:file,backend,minInputLength:128,maxInputLength:512});
  self.postMessage({stage:kind==='chat'?'Modello caricato. Generazione…':'Modello caricato. Calcolo dei vettori…'});
  identity=key;return {engine:current,meta};
}
self.onmessage=async({data})=>{
  try{
    const {engine,meta}=await engineFor(data.op==='embed'?'embedding':'chat',data.device,data.windowTokens);
    if(data.op==='embed'){
      const vectors=[];
      for(const input of data.texts){const result=await engine.computeEmbedding(input,{normalize:true});vectors.push(result.embedding);}
      self.postMessage({done:true,result:vectors});return;
    }
    const messages=data.messages.slice(0,-1), user=data.messages.at(-1);
    const conversation=await engine.createConversation({preface:{messages,extra_context:{enable_thinking:false}},
      sessionConfig:{maxOutputTokens:data.tokens}});
    try{
      const stream=conversation.sendMessageStreaming(user);
      for await(const chunk of stream){
        const body=chunk.content;
        if(typeof body==='string')self.postMessage({text:body});
        else for(const item of body||[])if(item.type==='text' && item.text)self.postMessage({text:item.text});
      }
    }finally{await conversation.delete();}
    self.postMessage({done:true,result:meta.name+' · '+meta.sha256.slice(0,12)+' · '+data.device.toUpperCase()});
  }catch(e){self.postMessage({error:e.message || String(e)});}
};
