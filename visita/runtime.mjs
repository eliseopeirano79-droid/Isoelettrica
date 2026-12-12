// Solo trasporto del server locale, da feat/medgemma-2-locale (9978071).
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
