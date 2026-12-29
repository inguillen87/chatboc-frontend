import {useEffect,useId,useState} from 'react';
import {BookmarkCheck,BookmarkPlus,Trash2} from 'lucide-react';
import {InstitutionalTextBlocks} from './InstitutionalTextBlocks';

type Labels=Record<string,string|undefined>;
export type SavedAnswer={id:string;title:string;text:string;saved_at:number;revision:string;updated_at?:string};
const MAX_SAVED=12;
const CHANGED='chatboc:respuestas-guardadas';
const key=(tenant:string)=>`chatboc.guardadas.${tenant}`;
const valid=(item:unknown):item is SavedAnswer=>Boolean(item)&&typeof (item as SavedAnswer).id==='string'&&(item as SavedAnswer).id.length<=120
  &&typeof (item as SavedAnswer).title==='string'&&(item as SavedAnswer).title.length<=250&&typeof (item as SavedAnswer).text==='string'&&(item as SavedAnswer).text.length<=12000
  &&typeof (item as SavedAnswer).saved_at==='number'&&typeof (item as SavedAnswer).revision==='string';

/** The answers this person chose to keep on this device. Storage can be missing or full: then there are none. */
export function readSavedAnswers(tenant:string):SavedAnswer[] {
  try{
    const stored=JSON.parse(window.localStorage.getItem(key(tenant))??'[]') as unknown;
    return Array.isArray(stored)?stored.filter(valid).slice(0,MAX_SAVED):[];
  }catch{return [];}
}
function keep(tenant:string,list:SavedAnswer[]):boolean {
  try{
    if(list.length)window.localStorage.setItem(key(tenant),JSON.stringify(list.slice(0,MAX_SAVED)));
    else window.localStorage.removeItem(key(tenant));
    window.dispatchEvent(new Event(CHANGED));
    return true;
  }catch{return false;}
}
/** Keep an answer, newest first; saving it again refreshes its text. Returns false when this device cannot keep it. */
export function saveAnswer(tenant:string,answer:Omit<SavedAnswer,'saved_at'>,now=Date.now()):boolean {
  return keep(tenant,[{...answer,revision:answer.revision.slice(0,16),saved_at:now},...readSavedAnswers(tenant).filter(item=>item.id!==answer.id)]);
}
export function removeSavedAnswer(tenant:string,id:string):boolean {
  return keep(tenant,readSavedAnswers(tenant).filter(item=>item.id!==id));
}
function useSaved(tenant:string) {
  const [list,setList]=useState<SavedAnswer[]>(()=>readSavedAnswers(tenant));
  useEffect(()=>{
    const refresh=()=>setList(readSavedAnswers(tenant));
    refresh();
    window.addEventListener(CHANGED,refresh);window.addEventListener('storage',refresh);
    return ()=>{window.removeEventListener(CHANGED,refresh);window.removeEventListener('storage',refresh);};
  },[tenant]);
  return list;
}
const day=(stamp:number)=>{try{return new Date(stamp).toLocaleDateString('es-AR',{day:'numeric',month:'long'});}catch{return '';}};

/** One button under an answer: keep it on this device to read it where there is no signal. Nothing leaves the device. */
export function SaveAnswerButton({tenant,answer,labels}:{tenant:string;answer:Omit<SavedAnswer,'saved_at'>;labels:Labels}) {
  const saved=useSaved(tenant).some(item=>item.id===answer.id);
  const [failed,setFailed]=useState(false);
  return <>
    <button type="button" className="institutional-answer-actions__button" data-action="save-answer" aria-pressed={saved}
      onClick={()=>setFailed(!(saved?removeSavedAnswer(tenant,answer.id):saveAnswer(tenant,answer)))}>
      {saved?<BookmarkCheck size={17} aria-hidden="true"/>:<BookmarkPlus size={17} aria-hidden="true"/>}
      <span>{saved?(labels.saved_saved??'Guardada en este dispositivo'):(labels.saved_save??'Guardar para leer sin conexión')}</span>
    </button>
    {failed?<span role="alert" className="institutional-saved__failed">{labels.saved_failed??'Este dispositivo no pudo guardarla.'}</span>:null}
  </>;
}

/**
 * The answers kept on this device, readable with no connection. Each one says when it was kept, because
 * the published answer may have changed since. `offline` is the screen shown when the assistant itself
 * could not be loaded: then these are all there is.
 */
export default function InstitutionalSavedAnswers({tenant,labels,offline=false,currentRevision}:{tenant:string;labels:Labels;offline?:boolean;currentRevision?:string|null}) {
  const list=useSaved(tenant);
  const id=useId();
  if(!list.length)return null;
  const title=(labels.saved_title??'Respuestas guardadas en este dispositivo')+` (${list.length})`;
  const items=<ul className="institutional-saved__list">{list.map(item=>{
    const stale=Boolean(currentRevision)&&currentRevision!.slice(0,16)!==item.revision;
    return <li key={item.id}><details>
      <summary>{item.title}</summary>
      <p className="institutional-saved__note">{(labels.saved_note??'Guardada el {date}.').replace('{date}',day(item.saved_at))} {stale||offline?(labels.saved_stale??'Puede haber cambiado: cuando tengas conexión, abrila de nuevo.'):''}</p>
      <div className="institutional-assistant__prose"><InstitutionalTextBlocks text={item.text}/></div>
      <button type="button" className="institutional-answer-actions__button" onClick={()=>removeSavedAnswer(tenant,item.id)}>
        <Trash2 size={17} aria-hidden="true"/><span>{labels.saved_remove??'Quitar de este dispositivo'}</span></button>
    </details></li>;})}</ul>;
  if(offline)return <section className="institutional-saved institutional-saved--offline" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>{title}</h2>
    <p>{labels.saved_offline??'No hay conexión. Estas son las respuestas que guardaste en este dispositivo.'}</p>{items}</section>;
  return <details className="institutional-saved"><summary id={`${id}-title`}>{title}</summary>{items}</details>;
}
