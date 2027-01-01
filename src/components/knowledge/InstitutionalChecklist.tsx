import {useEffect,useId,useState} from 'react';
import {ListChecks,Share2} from 'lucide-react';
import {openInstitutionalWhatsAppShare} from './InstitutionalTextBlocks';

import {H4} from './niveles';
type Labels=Record<string,string|undefined>;
const KEEP_DAYS=120;

/** Where the ticks of one answer live on this device. The answer's version is part of it: a corrected list starts clean. */
export const checklistKey=(tenant:string,revision:string,node:string)=>`chatboc.lista.${tenant}.${revision.slice(0,16)}.${node}`;

/** Ticks kept on this device only. Storage can be missing or full: the list then works without remembering. */
export function readChecklist(key:string,total:number):boolean[] {
  try{
    const saved=JSON.parse(window.localStorage.getItem(key)??'null') as {done?:unknown;at?:unknown}|null;
    if(saved&&Array.isArray(saved.done)&&saved.done.length===total&&saved.done.every(value=>typeof value==='boolean')
      &&typeof saved.at==='number'&&Date.now()-saved.at<KEEP_DAYS*86400000)return saved.done as boolean[];
  }catch{/* nothing remembered */}
  return Array.from({length:total},()=>false);
}
function keepChecklist(key:string,done:boolean[]) {
  try{
    if(done.some(Boolean))window.localStorage.setItem(key,JSON.stringify({done,at:Date.now()}));
    else window.localStorage.removeItem(key);
  }catch{/* nothing remembered */}
}

/** The list as a WhatsApp message to oneself: what is ready and what is missing, with the page to come back to. */
export function checklistMessage(title:string,items:string[],done:boolean[],labels:Labels,pageUrl:string):string {
  const have=items.filter((_,index)=>done[index]),missing=items.filter((_,index)=>!done[index]);
  const part=(heading:string,list:string[],mark:string)=>list.length?[`*${heading}*`,...list.map(item=>`${mark} ${item}`)].join('\n'):'';
  return [`*${title}*`,part(labels.checklist_missing??'Me falta',missing,'☐'),part(labels.checklist_have??'Ya lo tengo',have,'☑'),pageUrl].filter(Boolean).join('\n\n').slice(0,3500);
}

/**
 * The documents an answer asks for, as a list the person ticks off while they gather them. It is the
 * answer's own list, word for word. The ticks stay on this device and nowhere else; the list can be
 * sent to oneself by WhatsApp to have it at the counter.
 */
export default function InstitutionalChecklist({tenant,revision,nodeId,title,items,labels,pageUrl}:{tenant:string;revision:string;nodeId:string;title:string;items:string[];labels:Labels;pageUrl:string}) {
  const key=checklistKey(tenant,revision,nodeId);
  const [done,setDone]=useState<boolean[]>(()=>readChecklist(key,items.length));
  // Someone who already ticked something comes back to their list open.
  const [open,setOpen]=useState(()=>readChecklist(key,items.length).some(Boolean));
  const id=useId();
  useEffect(()=>{const saved=readChecklist(key,items.length);setDone(saved);setOpen(saved.some(Boolean));},[key,items.length]);
  const count=done.filter(Boolean).length;
  const change=(next:boolean[])=>{setDone(next);keepChecklist(key,next);};
  const progress=count===items.length?(labels.checklist_done??'Ya tenés todo.')
    :(labels.checklist_progress??'Tenés {done} de {total}.').replace('{done}',String(count)).replace('{total}',String(items.length));
  return <section className="institutional-checklist" aria-labelledby={`${id}-title`}>
    <button type="button" className="institutional-answer-actions__button institutional-checklist__toggle" aria-expanded={open} aria-controls={`${id}-list`}
      onClick={()=>setOpen(value=>!value)}><ListChecks size={17} aria-hidden="true"/><span id={`${id}-title`}>{open?(labels.checklist_close??'Cerrar la lista'):(labels.checklist_open??'Armar mi lista para llevar')}</span></button>
    <div id={`${id}-list`} hidden={!open} className="institutional-checklist__panel">
      <H4>{labels.checklist_title??'Mi lista para llevar'}</H4>
      <p className="institutional-checklist__help">{labels.checklist_help??'Marcá lo que ya tenés. Queda guardado solo en este dispositivo.'}</p>
      <ul>{items.map((item,index)=><li key={index}>
        <label><input type="checkbox" checked={done[index]??false} onChange={event=>change(done.map((value,position)=>position===index?event.target.checked:value))}/><span>{item}</span></label>
      </li>)}</ul>
      <p className="institutional-checklist__progress" role="status">{progress}</p>
      <div className="institutional-checklist__actions">
        <button type="button" className="institutional-answer-actions__button" data-action="share-checklist"
          onClick={()=>openInstitutionalWhatsAppShare(`https://wa.me/?text=${encodeURIComponent(checklistMessage(title,items,done,labels,pageUrl))}`)}>
          <Share2 size={17} aria-hidden="true"/><span>{labels.checklist_share??'Enviarme la lista por WhatsApp'}</span></button>
        {count?<button type="button" className="institutional-answer-actions__button" onClick={()=>change(items.map(()=>false))}>{labels.checklist_clear??'Desmarcar todo'}</button>:null}
      </div>
    </div>
  </section>;
}
