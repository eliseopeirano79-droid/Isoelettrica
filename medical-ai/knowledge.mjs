import {all,assets,assetsReady,get,remove,transact} from './storage.mjs';
export const disciplines=['Anatomia','Fisiologia','Fisiopatologia','Cardiologia','Elettrofisiologia','Ecocardiografia','Cardiochirurgia','Farmacologia cardiovascolare'];
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const stop=new Set('a al alla alle con che come da dal dalla degli dei del della delle di è e gli il in la le lo nel nella non o per più quale quali si su sul sulla un una uno'.split(' ').map(fold));
function terms(text){return (fold(text).match(/[a-z0-9]+/g)||[]).filter(t=>t.length>1&&!stop.has(t));}
function chunks(text){
  const words=text.trim().split(/\s+/), out=[];
  for(let i=0;i<words.length;i+=138){const s=words.slice(i,i+160).join(' ').slice(0,2400);if(s)out.push(s);if(i+160>=words.length)break;}
  return out;
}
export async function passages(file) {
  if(file.size>35*1024*1024)throw Error('Dimensione massima per documento: 35 MiB.');
  let pages=[];
  if(/\.pdf$/i.test(file.name)){
    if(!await assetsReady('pdf'))throw Error('Installa il lettore PDF locale nelle impostazioni.');
    const [main,worker]=await assets('pdf');
    const pdfjs=await import(new URL(main.local,import.meta.url));
    pdfjs.GlobalWorkerOptions.workerSrc=new URL(worker.local,import.meta.url).href;
    const job=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:false,
      disableFontFace:true,useWorkerFetch:false,stopAtErrors:true});
    const pdf=await job.promise;
    try{
      if(pdf.numPages>1200)throw Error('Dividi il PDF in volumi di massimo 1200 pagine.');
      for(let i=1;i<=pdf.numPages;i++){
        const page=await pdf.getPage(i), content=await page.getTextContent();
        pages.push({loc:'p. '+i,text:content.items.map(x=>x.str||'').join(' ')});page.cleanup();
      }
    }finally{await job.destroy();}
  }else if(/\.(txt|md)$/i.test(file.name)){
    let loc='inizio', buf=[];
    for(const line of (await file.text()).split(/\r?\n/)){
      if(/^#{1,6}\s+/.test(line)){pages.push({loc,text:buf.join(' ')});loc=line.replace(/^#+\s+/,'').slice(0,110);buf=[];}
      else buf.push(line);
    }
    pages.push({loc,text:buf.join(' ')});
  }else throw Error('Scegli un PDF con testo, TXT o Markdown.');
  const result=pages.flatMap(p=>chunks(p.text).map((text,i)=>({loc:p.loc+' · §'+(i+1),text})));
  if(!result.length)throw Error('Nessun testo estraibile. Per una scansione serve una copia con OCR.');
  if(result.length>5500)throw Error('Documento troppo esteso. Suddividilo in capitoli.');
  return result;
}
export class MedicalKnowledgeBase {
  constructor(web){this.web=web;}
  list(){return all('documents');}
  delete(id){return remove('documents',id);}
  async import(file,subject,{semantic=false,signal,progress}){
    if(!disciplines.includes(subject))throw Error('Disciplina sconosciuta.');
    const id=subject+'/'+file.name.normalize('NFC'), rows=await passages(file);
    const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
    const revision=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    const meta=semantic?await get('models','embedding'):null;
    if(semantic && !meta)throw Error('Installa EmbeddingGemma 2 per l’indice semantico.');
    const previous=await get('documents',id);
    for(let i=0;semantic && i<rows.length;i+=8){
      signal.throwIfAborted();const part=rows.slice(i,i+8);
      const vec=await this.web.embed(part.map(x=>'task: search result | text: '+x.text.trim()),signal);
      part.forEach((v,j)=>{v.vector=Float32Array.from(vec[j]);});progress?.(Math.min(i+8,rows.length),rows.length);
    }
    signal.throwIfAborted();
    const doc={id,title:file.name,subject,revision,embedding:meta?.sha256||null,rows};
    // Publisher un solo record con tutti i passaggi. Un'importazione concorrente o una cancellazione prevale.
    let conflict=false;
    await transact('documents','readwrite',s=>{const check=s.get(id);check.onsuccess=()=>{
      if(check.result?.revision!==previous?.revision){conflict=true;return;}s.put(doc,id);
    };return check;});
    if(conflict)throw Error('Il documento è cambiato durante l’indicizzazione. Riapri la versione corrente.');
    return doc;
  }
  async search(query,{signal,semantic=false}={}){
    const docs=await this.list();if(!docs.length)return [];
    const key=semantic?(await get('models','embedding'))?.sha256:null;
    if(semantic && !key)throw Error('Installa EmbeddingGemma 2 per la ricerca semantica.');
    if(semantic && !docs.some(d=>d.embedding===key))throw Error('Reimporta almeno un documento con indicizzazione semantica attiva.');
    const vector=key?(await this.web.embed(['task: search query | text: '+query.trim()],signal))[0]:null;
    const words=[...new Set(terms(query))], hits=[];
    for(const doc of docs)for(const [i,row] of doc.rows.entries()){
      const present=new Set(terms(row.text+' '+doc.title+' '+row.loc));
      const lexical=words.filter(t=>present.has(t)).length/Math.max(1,words.length);
      let cosine=0;
      if(vector && doc.embedding===key && row.vector?.length===vector.length)
        for(let j=0;j<vector.length;j++)cosine+=row.vector[j]*vector[j];
      if(!lexical && cosine<.40)continue;
      hits.push({score:lexical*.55+cosine*.45,doc:doc.id,revision:doc.revision,title:doc.title,loc:row.loc,index:i,text:row.text});
    }
    return hits.sort((a,b)=>b.score-a.score).slice(0,3).map((h,i)=>({...h,tag:'F'+(i+1)}));
  }
}
// La consultazione mostra solo affermazioni con una citazione letterale rintracciabile nel passaggio.
export function groundedAnswer(raw,hits) {
  const cleaned=raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
  let result;try{result=JSON.parse(cleaned);}catch{throw Error('Risposta senza citazioni verificabili. Riformula la domanda o consulta i passaggi.');}
  if(!Array.isArray(result.punti) || !result.punti.length || result.punti.length>12)throw Error('Nessun passaggio documentato.');
  return result.punti.map(p=>{
    const ref=hits.find(x=>x.tag===p.fonte), quote=p.citazione?.trim();
    if(!ref || typeof p.testo!=='string' || typeof quote!=='string' || quote.length<10 || !ref.text.includes(quote))
      throw Error('Il modello ha restituito una fonte o una citazione non riscontrabile.');
    return p.testo.trim()+' ['+ref.tag+']\n«'+quote+'»';
  }).join('\n\n');
}
