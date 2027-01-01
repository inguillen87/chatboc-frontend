import React,{useEffect,useState} from 'react';
import {Bell,BellOff,BellRing} from 'lucide-react';
import {apiFetch} from '@/utils/api';
import {knowledgeEndpoint} from './institutionalAssistantContract';

import {H4} from './niveles';
type Copy=Record<string,string>;
const KEYS=['notify_title','notify_on','notify_description','notify_enable','notify_enabling','notify_test','notify_disable','notify_enabled',
  'notify_disabled','notify_blocked','notify_not_ready','notify_failed','notify_test_sent','notify_test_failed'] as const;
const bytes=(key:string)=>Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const text=(buffer:ArrayBuffer|null|undefined)=>buffer?btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''):'';
/** The worker is what receives the notice: without one (or while it installs) there is nothing to switch on. */
const worker=()=>Promise.race([navigator.serviceWorker.ready,new Promise<null>(done=>setTimeout(()=>done(null),4000))]);

/** «Avisame en este dispositivo» for the institution's team. Every sentence comes from the server. */
export function InstitutionalTeamNotices({slug}:{slug:string}) {
  const supported=typeof window!=='undefined'&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
  const [setup,setSetup]=useState<{key:string;ui:Copy}|null>(null);
  const [active,setActive]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const call=<T,>(path:string,body?:unknown)=>apiFetch<T>(`${knowledgeEndpoint(slug,'admin')}/notices${path}`,{tenantSlug:slug,cache:'no-store',singleAttempt:true,
    omitEntityToken:true,omitChatSessionId:true,isWidgetRequest:false,persistTenantSlug:false,...(body===undefined?{method:'GET' as const}:{method:'POST' as const,body})});

  useEffect(()=>{
    if(!supported)return;
    let current=true;
    setSetup(null);setActive(false);setMessage('');
    void (async()=>{
      try{
        const state=await call<{clave?:unknown;ui?:unknown}>('');
        const ui=state.ui as Copy|undefined;
        if(typeof state.clave!=='string'||!ui||!KEYS.every(key=>typeof ui[key]==='string'&&ui[key]))return;
        if(!current)return;
        setSetup({key:state.clave,ui});
        const existing=await (await worker())?.pushManager.getSubscription();
        if(!existing||text(existing.options.applicationServerKey)!==state.clave)return;
        const mine=await call<{activo?:boolean}>('/state',{endpoint:existing.endpoint});
        if(current)setActive(mine.activo===true);
      }catch{/* an older server or no connection: the board works without this */}
    })();
    return()=>{current=false;};
  },[slug,supported]);

  if(!supported||!setup)return null;
  const ui=setup.ui;
  const run=async(action:()=>Promise<void>,failed:string)=>{setBusy(true);setMessage('');try{await action();}catch{setMessage(failed);}finally{setBusy(false);}};
  const enable=()=>run(async()=>{
    if(await Notification.requestPermission()!=='granted'){setMessage(ui.notify_blocked);return;}
    const registration=await worker();
    if(!registration){setMessage(ui.notify_not_ready);return;}
    let subscription=await registration.pushManager.getSubscription();
    // Subscribed with another key (the server's secret changed): this device has to subscribe again.
    if(subscription&&text(subscription.options.applicationServerKey)!==setup.key){await subscription.unsubscribe();subscription=null;}
    subscription??=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(setup.key)});
    await call('',{endpoint:subscription.endpoint,p256dh:text(subscription.getKey('p256dh')),auth:text(subscription.getKey('auth'))});
    setActive(true);setMessage(ui.notify_enabled);
  },ui.notify_failed);
  // The browser keeps its address: other notices of this same site may be using it.
  const disable=()=>run(async()=>{
    const existing=await (await worker())?.pushManager.getSubscription();
    if(existing)await call('/off',{endpoint:existing.endpoint});
    setActive(false);setMessage(ui.notify_disabled);
  },ui.notify_failed);
  const test=()=>run(async()=>{
    const result=await call<{entregados?:number}>('/test',{});
    setMessage(result.entregados?ui.notify_test_sent:ui.notify_test_failed);
  },ui.notify_test_failed);

  return <section aria-label={ui.notify_title} className="institutional-board__card institutional-board__notices">
    <div>{active?<BellRing size={26} aria-hidden="true" data-on="true"/>:<Bell size={26} aria-hidden="true"/>}
      <div><H4>{active?ui.notify_on:ui.notify_title}</H4><p>{ui.notify_description}</p></div></div>
    <div>{active?<>
      <button type="button" disabled={busy} onClick={()=>void test()}>{ui.notify_test}</button>
      <button type="button" disabled={busy} onClick={()=>void disable()}><BellOff size={17} aria-hidden="true"/>{ui.notify_disable}</button></>
      :<button type="button" data-primary="true" disabled={busy} onClick={()=>void enable()}><Bell size={17} aria-hidden="true"/>{busy?ui.notify_enabling:ui.notify_enable}</button>}</div>
    <p role="status">{message}</p>
  </section>;
}
