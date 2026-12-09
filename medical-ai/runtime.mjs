import {assetsReady} from './storage.mjs';

export class WebRuntime {
  worker=null; busy=false; idle=null;
  constructor(onStage,device='gpu'){this.onStage=onStage;this.device=device;this.windowTokens=8192;}
  async available(){
    if(!isSecureContext)throw Error('Serve HTTPS o localhost per l’inferenza su dispositivo.');
    if(this.device==='gpu' && (!navigator.gpu || !await navigator.gpu.requestAdapter()))throw Error('WebGPU non ha fornito un adattatore su questo dispositivo.');
    if(!await assetsReady('litert'))throw Error('Installa il motore LiteRT nelle impostazioni.');
  }
  async request(data,signal,onText){
    if(this.busy)throw Error('Il motore sta già lavorando.');
    this.busy=true;clearTimeout(this.idle);
    try{
      await this.available();signal.throwIfAborted();
      this.worker ??= new Worker(new URL('./runtime-worker.js',import.meta.url));
      const worker=this.worker;
      return await new Promise((resolve,reject)=>{
        let watchdog;
        const arm=()=>{clearTimeout(watchdog);watchdog=setTimeout(()=>{this.unload();finish(reject,Error('Il motore non risponde da quattro minuti. Verifica memoria e supporto della GPU.'));},240000);};
        const abort=()=>{this.unload();finish(reject,signal.reason || new DOMException('Interrotta','AbortError'));};
        const finish=(fn,value)=>{clearTimeout(watchdog);signal.removeEventListener('abort',abort);worker.onmessage=null;worker.onerror=null;fn(value);};
        signal.addEventListener('abort',abort,{once:true});
        worker.onerror=e=>{this.unload();finish(reject,Error(e.message||'Il sistema ha chiuso il processo LiteRT.'));};
        worker.onmessage=({data:r})=>{
          arm();
          if(r.stage)this.onStage?.(r.stage);
          else if(r.error){this.unload();finish(reject,Error(r.error));}
          else if(r.done)finish(resolve,r.result);
          else if(r.text){try{onText?.(r.text);}catch(error){this.unload();finish(reject,error);}}
        };
        arm();worker.postMessage({...data,device:this.device,windowTokens:this.windowTokens});
      });
    }finally{this.busy=false;this.idle=setTimeout(()=>this.unload(),90000);}
  }
  generate(messages,{signal,tokens,onText}){return this.request({op:'chat',messages,tokens},signal,onText);}
  embed(texts,signal){return this.request({op:'embed',texts},signal);}
  unload(){clearTimeout(this.idle);this.worker?.terminate();this.worker=null;}
}
export function localHost(host) {
  if(['localhost','127.0.0.1','[::1]'].includes(host))return 'dispositivo';
  const ip=host.split('.').map(Number);
  if(ip.length===4 && ip.every(n=>Number.isInteger(n)&&n>=0&&n<=255) &&
     (ip[0]===10 || ip[0]===192&&ip[1]===168 || ip[0]===172&&ip[1]>=16&&ip[1]<=31))return 'rete locale';
  return null;
}
export async function* readCompletion(body) {
  if(!body)throw Error('Risposta senza flusso.');
  const reader=body.getReader(), decoder=new TextDecoder();let buffer='',complete=false;
  try{
    while(!complete){
      const part=await reader.read();buffer+=decoder.decode(part.value,{stream:!part.done});
      if(part.done)buffer+='\n';
      let end;
      while((end=buffer.indexOf('\n'))!==-1){
        const line=buffer.slice(0,end).trim();buffer=buffer.slice(end+1);
        if(!line.startsWith('data:'))continue;
        const data=line.slice(5).trim();if(data==='[DONE]'){complete=true;break;}
        const chunk=JSON.parse(data);
        if(chunk.error)throw Error('Generazione interrotta dal server.');
        const text=chunk.choices?.[0]?.delta?.content;
        if(typeof text==='string' && text)yield text;
      }
      if(part.done && !complete)throw Error('Connessione locale interrotta prima della fine della risposta.');
    }
  }finally{await reader.cancel().catch(()=>{});}
}
export class ServerRuntime {
  constructor(token=''){this.token=token;}
  get place(){return localHost(location.hostname);}
  async call(path,signal,body){
    if(!this.place || (this.place==='rete locale' && location.protocol!=='https:'))
      throw Error('Apri Isoelettrica dal server del Mac. Per l’iPad usa l’indirizzo HTTPS privato del Mac.');
    const res=await fetch('/medical-api/'+path,{method:body?'POST':'GET',signal,cache:'no-store',redirect:'error',
      credentials:'omit',headers:{'Content-Type':'application/json','X-Iso-Token':this.token},body:body?JSON.stringify(body):undefined});
    if(!res.ok)throw Error('Server locale: HTTP '+res.status+'. Verifica il codice di abbinamento e litert-lm serve.');
    return res;
  }
  async available(signal){
    const status=await (await this.call('status',signal)).json();
    if(status.model!=='medgemma-2-e4b' || status.protocol!==1)throw Error('Il server non espone l’alias MedGemma richiesto.');
    return status.model;
  }
  async generate(messages,{signal,tokens,onText}){
    const model=await this.available(signal);
    const res=await this.call('chat',signal,{messages,max_tokens:tokens});
    for await(const text of readCompletion(res.body))onText(text);
    return model+' · '+this.place;
  }
  unload(){}
}
