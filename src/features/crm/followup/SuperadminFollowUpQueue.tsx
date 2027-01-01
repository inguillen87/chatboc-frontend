import React,{useEffect,useMemo,useRef,useState} from 'react';
import {CalendarClock,RefreshCw,Search} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {ContactFollowUpDialog} from './ContactFollowUpDialog';
import {followUpApi} from './followUpApi';
import {browserTimeZone,followUpDateLabel,followUpState,filterFollowUpRows,FOLLOW_UP_LABELS,type FollowUpQueueView,type FollowUpRow} from './followUpModel';
import './followUp.css';
export default function SuperadminFollowUpQueue(){
  const [data,setData]=useState<Awaited<ReturnType<typeof followUpApi.list>>|null>(null);
  const [loading,setLoading]=useState(true),[error,setError]=useState('');
  const [view,setView]=useState<FollowUpQueueView>('all'),[query,setQuery]=useState(''),[now,setNow]=useState(()=>new Date());
  const [selected,setSelected]=useState<FollowUpRow|null>(null);
  const [focusRequest,setFocusRequest]=useState(0);
  const heading=useRef<HTMLHeadingElement>(null),resultsSummary=useRef<HTMLParagraphElement>(null);
  const returningAfterSave=useRef(false);
  const alive=useRef(false),lock=useRef(false),revision=useRef(0),trigger=useRef<HTMLElement|null>(null),changed=useRef(false);
  const load=async()=>{if(lock.current)return;lock.current=true;const version=++revision.current;setLoading(true);setError('');setData(null);
    try{const rows=await followUpApi.list();if(alive.current&&version===revision.current){setData(rows);setNow(new Date());}}
    catch{if(alive.current&&version===revision.current){setSelected(null);setError('No se pudo verificar la agenda. No se conservan contactos anteriores.');}}
    finally{if(version===revision.current){lock.current=false;if(alive.current)setLoading(false);}}
  };
  useEffect(()=>{alive.current=true;lock.current=false;void load();return()=>{alive.current=false;revision.current+=1;};},[]);
  useEffect(()=>{const timer=window.setInterval(()=>setNow(new Date()),60_000);return()=>window.clearInterval(timer);},[]);
  const counts=useMemo(()=>{const result:Record<FollowUpQueueView,number>={all:data?.items.length||0,overdue:0,today:0,scheduled:0,unscheduled:0,unverified:0};data?.items.forEach(row=>result[followUpState(row.nextActionAt,now)]+=1);return result;},[data,now]);
  const visible=useMemo(()=>filterFollowUpRows(data?.items||[],view,query,now),[data,view,query,now]);
  const showPriority=(priority:FollowUpQueueView)=>{
    setView(priority);setQuery('');setFocusRequest(value=>value+1);
  };
  useEffect(()=>{
    if(focusRequest>0){
      resultsSummary.current?.focus({preventScroll:true});
      resultsSummary.current?.scrollIntoView?.({block:'nearest',behavior:'auto'});
    }
  },[focusRequest]);
  const restoreAgendaFocus=()=>{
    // Saved rows disappear during refresh or move out of the active priority.
    // Late responses must never move focus after the operator moved on.
    if(!returningAfterSave.current&&trigger.current?.isConnected){
      trigger.current.focus({preventScroll:true});
    }else heading.current?.focus();
  };
  const close=()=>{
    returningAfterSave.current=changed.current;setSelected(null);
    if(changed.current){changed.current=false;void load();}
  };
  return <section className="followup-queue" aria-label="Agenda de próximos contactos">
    <header className="followup-heading"><h2 ref={heading} tabIndex={-1}><CalendarClock size={18} aria-hidden="true"/>Agenda de próximos contactos</h2>
      <Button variant="outline" disabled={loading||Boolean(selected)} size="icon" className="followup-refresh" aria-label="Actualizar agenda" title="Actualizar agenda" onClick={()=>void load()}><RefreshCw size={16} aria-hidden="true"/></Button></header>
    {data && (counts.overdue > 0 || counts.today > 0 || counts.unverified > 0) ? (
      <div className="followup-attention" role="status" aria-label="Atención requerida">
        <div>
          <strong>Atención requerida</strong>
          <p>{counts.overdue} vencido{counts.overdue===1?'':'s'} · {counts.today} para hoy · {counts.unverified} con fecha no verificable.</p>
        </div>
        <div className="followup-attention-actions">
          {counts.overdue>0 ? <Button type="button" variant="outline" onClick={()=>showPriority('overdue')}>Ver vencidos</Button> : null}
          {counts.today>0 ? <Button type="button" variant="outline" onClick={()=>showPriority('today')}>Ver hoy</Button> : null}
          {counts.unverified>0 ? <Button type="button" variant="outline" onClick={()=>showPriority('unverified')}>Revisar fechas</Button> : null}
        </div>
      </div>
    ) : null}
    <div className="followup-queue-filters" aria-label="Prioridades de seguimiento">{(Object.keys(FOLLOW_UP_LABELS) as FollowUpQueueView[]).filter(key=>key!=='unverified'||view===key||counts.unverified>0).map(key=><button type="button" key={key} aria-pressed={view===key} disabled={loading||Boolean(error)} onClick={()=>setView(key)}><span>{FOLLOW_UP_LABELS[key]}</span><strong>{data?counts[key]:'—'}</strong></button>)}</div>
    <label className="followup-search"><Search size={16} aria-hidden="true"/><span className="sr-only">Buscar contacto u organización</span><input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Contacto u organización"/></label>
    {loading?<p role="status">Consultando agenda…</p>:error?<p role="alert" className="followup-warning">{error}</p>:<>
      <p ref={resultsSummary} tabIndex={-1} data-testid="followup-results-summary" role="status" className="followup-note followup-results-summary"><span title={`Horarios de ${browserTimeZone()}. Trae hasta 100 contactos.`}>{visible.length===1?'1 contacto':`${visible.length} contactos`}{data&&visible.length!==data.items.length?` de ${data.items.length}`:''}.</span>{data?.excluded?` ${data.excluded===1?'Uno no se muestra porque no se pudo identificar':`${data.excluded} no se muestran porque no se pudieron identificar`}.`:''}</p>
      {!visible.length?<div className="followup-empty"><p>No hay contactos que coincidan con estos filtros.</p>{(view!=='all'||query.trim())?<Button type="button" variant="outline" onClick={()=>showPriority('all')}>Limpiar búsqueda y prioridad</Button>:null}</div>:<ul className="followup-rows">{visible.map(row=><li key={row.key}>
        <button type="button" aria-label={`Seguimiento de ${row.name} en ${row.organization}`} onClick={event=>{returningAfterSave.current=false;trigger.current=event.currentTarget;setSelected(row);}}>
          <span><strong>{row.name}</strong><span className="followup-note">{row.organization}</span></span>
          <span><span className={`followup-state state-${followUpState(row.nextActionAt,now)}`}>{FOLLOW_UP_LABELS[followUpState(row.nextActionAt,now)]}</span>{row.nextActionAt!==null&&followUpState(row.nextActionAt,now)!=='unverified'?<span className="followup-date">{followUpDateLabel(row.nextActionAt)}</span>:null}</span>
        </button></li>)}</ul>}
    </>}
    {selected&&<ContactFollowUpDialog identity={selected} returnFocus={trigger.current} onReturnFocus={restoreAgendaFocus} onClose={close} onSaved={()=>{changed.current=true;}}/>}
  </section>;
}
