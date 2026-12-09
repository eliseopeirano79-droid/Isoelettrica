// Le proposte descrivono esclusivamente controlli mostrati all'utente. Il modello non ottiene il setter.
export function actionsFor(w) {
  const view=w.ISO_APP?.contestoTutor()?.view, d=w.document, result=[];
  const action=(code,label,get,set,to,scope,allowed=()=>true)=>{
    const before=get(), key=scope();
    if(before===to || before==null)return;
    const valid=()=>scope()===key;
    result.push({code,label,apply(){
      if(!valid() || get()!==before || !allowed())throw Error('Lo stato del simulatore è cambiato.');
      set(to);
      if(get()!==to)throw Error('Il controllo non ha accettato la modifica.');
      return ()=>{if(!valid() || get()!==to)throw Error('Lo stato è cambiato dopo l’applicazione.');set(before);};
    }});
  };
  if(view==='eco'){
    const e=w.ISO_ECO?.contestoTutor();if(!e?.pronto)return [];
    const scope=()=>{const s=w.ISO_ECO.contestoTutor();return [w.ISO_APP.contestoTutor().view,s.idQuadro,s.lesione?.id,s.lesione?.grado,s.vistaBersaglio,d.querySelector('#v-eco')?.dataset.mode].join('/');};
    const b=d.querySelector('#ecoColor');
    if(b)action('COLOR','Alterna Color Doppler',()=>b.getAttribute('aria-pressed')==='true',()=>b.click(),b.getAttribute('aria-pressed')!=='true',scope);
    const select=d.querySelector('#ecoStruttura');
    if(select && d.querySelector('#v-eco')?.dataset.mode==='guida')for(const opt of select.options){
      if(opt.value && e.struttureVisibili.includes(opt.value))action('ECO_'+opt.value,'Evidenzia '+opt.textContent,()=>select.value,v=>{select.value=v;select.dispatchEvent(new w.Event('change'));},opt.value,scope,()=>w.ISO_ECO.contestoTutor().struttureVisibili?.includes(opt.value));
    }
  }else if(view==='trace'){
    const raw=w.ISO_APP.contestoTutor();if(raw.intervalli?.state==='campionato')return [];
    const scope=()=>[w.ISO_APP.contestoTutor().view,w.ISO_APP.contestoTutor().id,w.ISO_APP.contestoTutor().strisciaAttiva].join('/');
    const chips=[...d.querySelectorAll(raw.strisciaAttiva?'#stLeads button':'#p-card .chip')];
    const current=()=>w.ISO_APP.contestoTutor().derivazione || '';
    const select=v=>{const target=chips.find(b=>b.dataset.l===(v||current()));if(target)target.click();};
    if(current() && !chips.some(b=>b.dataset.l===current()))return [];
    for(const b of chips)action('ECG_'+b.dataset.l,'Evidenzia derivazione '+b.dataset.l,current,select,b.dataset.l,scope);
  }
  return result;
}
