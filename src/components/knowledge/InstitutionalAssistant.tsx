import {InstitutionalHowItWorks,InstitutionalPlacesMap,InstitutionalTopicPicker} from './InstitutionalHomeSections';
import {pictogramFor} from './pictograms';
import {isInternalSource} from './internalSources';
import {voiceCommand,type VoiceAction} from './voiceCommands';

import {HighlightedReading} from './HighlightedReading';
import React,{useEffect,useId,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,ArrowUp,BarChart3,BookOpen,ChevronRight,ClipboardCheck,FileText,Loader2,MapPin,MessageCircle,MessageSquare,Plus,Printer,Search,Share2,Type} from 'lucide-react';
import {SolapasPanel,idSolapa} from '@/components/ui/solapas-panel';
import {askWorkspace,changeWorkspace,loadWorkspace,knowledgeSourceExternalUrl,knowledgeUpdatedDay,knowledgeChecklist,isKnowledgeSourceNavigation,readKnowledgeAcronyms,type KnowledgeWorkspace,type KnowledgeNode,type KnowledgeSourceNavigationAnswer} from './institutionalAssistantContract';
import {KnowledgeSourceDialog,KnowledgeReviewDialog,type KnowledgeReview} from './InstitutionalAssistantDialogs';
import KnowledgeAnswerEditor from './KnowledgeAnswerEditor';
import KnowledgeHistory from './KnowledgeHistory';
import KnowledgeWhatsAppForm from './KnowledgeWhatsAppForm';
import KnowledgeAnnouncements from './KnowledgeAnnouncements';
import KnowledgeContentReview from './KnowledgeReview';
import KnowledgeMonthlyReport from './KnowledgeMonthlyReport';
import InstitutionalHelpLines,{asksForHelpLines,readHelpLines} from './InstitutionalHelpLines';
import KnowledgeHelpLines from './KnowledgeHelpLines';
import InstitutionalZoneCalendar,{readZoneCalendar,zoneAnswer,zoneQuestion,type Zone} from './InstitutionalZoneCalendar';
import InstitutionalAppointments from './InstitutionalAppointments';
import {asksForAppointments,readAppointments,type PublicAgenda,type TurnosUi} from './municipalTurnos';
import KnowledgeZoneCalendar from './KnowledgeZoneCalendar';
import KnowledgeAppointments from './KnowledgeAppointments';
import type {HelpLine} from './KnowledgeHelpLines';
import InstitutionalChecklist from './InstitutionalChecklist';
import InstitutionalSavedAnswers,{SaveAnswerButton} from './InstitutionalSavedAnswers';
import {KnowledgeSourceMetadata} from './InstitutionalAssistantSourceMetadata';
import {KnowledgeQuestionMetricsPanel} from './InstitutionalAssistantMetrics';
import {KnowledgeTestBatteryPanel} from './InstitutionalAssistantBattery';
import {DictationControl} from './DictationControl';
import {InstitutionalAcronyms,InstitutionalNoAnswerFallback,InstitutionalTextBlocks,buildInstitutionalPortalUrl,buildInstitutionalWhatsAppUrl,formatInstitutionalPrintDate,openInstitutionalWhatsAppShare,readInstitutionalLargeText,rememberInstitutionalLargeText,resolveInstitutionalNoAnswerLabels,resolveInstitutionalShareLabels} from './InstitutionalTextBlocks';
import {InstitutionalResponseAudio} from './InstitutionalResponseAudio';
import {InstitutionalEasyRead} from './InstitutionalEasyRead';
import {InstitutionalChoices,readInstitutionalChoiceNavigation} from './InstitutionalChoices';
import {InstitutionalLocality,mentionsLocality,readInstitutionalLocality,rememberInstitutionalLocality} from './InstitutionalLocality';
import {InstitutionalDocumentDownload,isHandoutSource} from './InstitutionalDocumentDownload';
import {InstitutionalAnswerFeedback} from './InstitutionalAnswerFeedback';
import {institutionalChoiceLabel,institutionalInitialMenuContext,institutionalPresentationMode,type InstitutionalPresentationMode} from '@/features/chat/institutionalChatMessage';
import {captureChatbocSessionRevision} from '@/utils/chatbocSessionRevision';
import {ViewState} from '@/components/app-shell/ViewState';
import {Button} from '@/components/ui/button';
import {safeInstitutionLogo,type PublishedTenantIdentity} from '@/utils/publishedTenantIdentity';
import {TENANT_READ_ALOUD_TARGET_ID,useTenantAccessibility} from '@/components/tenant/TenantAccessibilityBar';
import './institutionalAssistant.css';
import {H3,H4,SubidaDeTitulos} from './niveles';
export interface PublicKnowledgeAvailability {tenantSlug:string;tenantId:number;revision:string}
export type PublicKnowledgeLoadState='loading'|'published'|'unavailable'|'error';
interface Props {tenantSlug:string;sessionKey?:string;/** 1 when the host page has no first-level title of its own, so the assistant's title becomes the page's. Default 2. */headingLevel?:1|2;mode?:'admin'|'public';publicIdentity?:PublishedTenantIdentity|null;publicLayout?:'reader'|'services';adminLogo?:string|null;/** The institution's own page opens with the board of consultations. */showBoard?:boolean;onPublicKnowledgeAvailability?:(value:PublicKnowledgeAvailability|null)=>void;onPublicKnowledgeState?:(value:PublicKnowledgeLoadState)=>void}
function InstitutionalIdentityMark({logo,name}:{logo:string|null;name:string}) {
  const [failed,setFailed]=useState(false);
  return <div className="institutional-assistant__mark" aria-hidden="true">
    {logo&&!failed?<img src={logo} alt="" onError={()=>setFailed(true)}/>:name.slice(0,1)}
  </div>;
}
type ParteDelPanel='tablero'|'respuestas'|'datos'|'control'|'whatsapp';
const BATTERY_UI_KEYS=['test_battery','test_battery_description','test_battery_input','test_battery_limit','test_battery_run','test_battery_stop',
  'test_battery_summary','test_battery_question','test_battery_result','test_battery_topic','test_battery_answered','test_battery_uncovered',
  'test_battery_sources','test_battery_failed','test_battery_pending'] as const;
function AnswerFooter({node,logo,organization,mode,contactTopic,onContact,disabled}:{node:KnowledgeNode;logo:string|null;organization:string;
  mode:'admin'|'public';contactTopic:{id:string;label:string}|null;onContact:(id:string,origin:HTMLElement)=>void;disabled:boolean}){
  const dates=node.sources.map(source=>source.modified_at).filter((value):value is string=>typeof value==='string'&&!Number.isNaN(Date.parse(value)));
  const updated=dates.length?new Date(Math.max(...dates.map(value=>Date.parse(value)))):null;
  const official=node.sources.find(source=>knowledgeSourceExternalUrl(source,mode));
  return <footer className="institutional-answer-footer">
    <p className="institutional-answer-footer__meta">
      {logo?<img src={logo} alt="" width={24} height={24}/>:null}
      <span>{organization}</span>
      {updated?<span>· Actualizado el {updated.toLocaleDateString('es-AR',{day:'numeric',month:'long',year:'numeric'})}</span>:null}
      {official?<span>· Fuente: <a href={knowledgeSourceExternalUrl(official,mode)!} target="_blank" rel="noopener noreferrer">{official.title}</a></span>:null}
    </p>
    {contactTopic?<button type="button" className="institutional-answer-footer__human" disabled={disabled}
      onClick={event=>onContact(contactTopic.id,event.currentTarget)}>¿Preferís hablar con una persona? {contactTopic.label}</button>:null}
  </footer>;
}

/** What the acronyms of a card mean, for the small line under its short title. */
function cardAcronyms(text:string,acronyms:{acronym:string;expansion:string}[]) {
  const seen=new Set<string>();
  return acronyms.filter(({acronym,expansion})=>{
    if(seen.has(acronym)||text.includes(expansion.trim()))return false;
    if(!new RegExp(`(^|[^A-Za-zÁÉÍÓÚÑáéíóúñ])${acronym}(?![A-Za-zÁÉÍÓÚÑáéíóúñ])`).test(text))return false;
    seen.add(acronym);return true;
  });
}

/**
 * On the full page the answer opens at the top, under the fixed header: «nearest» left its title at the
 * bottom edge, with the search still filling the screen. Already in the upper half, it stays put.
 * Inside the chat panel only the panel moves, as before.
 */
function showAnswer(target:HTMLElement,onPage:boolean) {
  const top=target.getBoundingClientRect().top;
  if(onPage&&top>=88&&top<=window.innerHeight*.45)return;
  target.scrollIntoView?.({block:onPage?'start':'nearest',behavior:'auto'});
}

export default function InstitutionalAssistant(props:Props) {
  if(!props.tenantSlug||(props.mode!=='public'&&!props.sessionKey))return null;
  // When the assistant's title is the page's first-level title, its sections announce one level up (see niveles.tsx).
  return <SubidaDeTitulos value={props.headingLevel===1?1:0}><AssistantSession key={`${props.mode??'admin'}:${props.tenantSlug}:${props.sessionKey??'public'}:${captureChatbocSessionRevision()}`} {...props}/></SubidaDeTitulos>;
}
function AssistantSession({tenantSlug,mode='admin',publicIdentity,publicLayout='reader',adminLogo,showBoard=false,headingLevel=2,onPublicKnowledgeAvailability,onPublicKnowledgeState}:Props){
  const enSolapas=mode==='admin'&&showBoard;
  const [parteElegida,setParteElegida]=useState<ParteDelPanel|null>(null);
  const PageHeading = (headingLevel === 1 ? 'h1' : 'h2') as 'h2';
  const tenantAccessibility=useTenantAccessibility();
  const servicesLayout=mode==='public'&&publicLayout==='services';
  const [workspace,setWorkspace]=useState<KnowledgeWorkspace|null>(null),[nodes,setNodes]=useState<KnowledgeNode[]>([]);
  // A typed «explicámelo más simple» opens the easy-read version of that answer.
  const [easyReadRequest,setEasyReadRequest]=useState<{nodeId:string;token:number}|null>(null);
  // Canonical nodes that stay the conversation topic while an uncovered question is shown.
  const [topic,setTopic]=useState<KnowledgeNode[]>([]);
  const [lastUi,setLastUi]=useState<Record<string,string>|null>(null);
  const [presentation,setPresentation]=useState<InstitutionalPresentationMode>('answer');
  const [emptyHint,setEmptyHint]=useState(false);
  const [question,setQuestion]=useState(''),[asked,setAsked]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(false);
  const [errorStatus,setErrorStatus]=useState<number|null>(null);
  const [failedAnswer,setFailedAnswer]=useState<{id:string;text?:string;revision:string|null;tenantId:number}|null>(null);
  const [showSources,setShowSources]=useState(false),[localLarge,setLocalLarge]=useState(readInstitutionalLargeText),[uncovered,setUncovered]=useState(false);
  const [sourceNavigation,setSourceNavigation]=useState<(KnowledgeSourceNavigationAnswer&{originNodeId:string})|null>(null);
  const [highlightedSourceId,setHighlightedSourceId]=useState<string|null>(null);
  const [pending,setPending]=useState<KnowledgeReview|null>(null);
  const [printDate,setPrintDate]=useState<Date>(()=>new Date());
  const active=useRef(true),locked=useRef(false),heading=useRef<HTMLElement|null>(null),upload=useRef<HTMLInputElement>(null),serial=useRef(0);
  const questionId=useId();
  const assistantRoot=useRef<HTMLElement>(null),printTimeRef=useRef<HTMLTimeElement>(null),printOpenedDetails=useRef<HTMLDetailsElement[]>([]);
  const composerInput=useRef<HTMLTextAreaElement>(null);
  const pageHeading=useRef<HTMLHeadingElement>(null),reading=useRef<HTMLDivElement>(null);
  const sourcesTrigger=useRef<HTMLButtonElement>(null),reviewTrigger=useRef<HTMLElement|null>(null);
  const sourcesReturnFocus=useRef<HTMLElement|null>(null);
  const dialog=useRef<'sources'|'review'|null>(null),review=useRef<KnowledgeReview|null>(null);
  const returnToHeading=useRef(false),frame=useRef<number|null>(null);
  const recoveryFocus=useRef<number|null>(null);
  const requestFocus=useRef<{seq:number;origin:HTMLElement;owned:boolean;moved:boolean;disabledBlur:boolean;choiceRetiring:boolean;reviewCloseBlur:boolean;transferredPage:HTMLElement|null;retiringPageOrigin:boolean;review:boolean;completed:boolean}|null>(null);
  const large=servicesLayout&&tenantAccessibility?tenantAccessibility.largeText:localLarge;
  const setReadAloudAvailable=tenantAccessibility?.setReadAloudAvailable;
  useEffect(()=>{
    if(!servicesLayout||!setReadAloudAvailable)return;
    setReadAloudAvailable(Boolean(!busy&&!error&&!showSources&&workspace?.audio_reading&&workspace.revision&&nodes.length>0));
    return()=>setReadAloudAvailable(false);
  },[busy,error,nodes.length,servicesLayout,setReadAloudAvailable,showSources,workspace?.audio_reading,workspace?.revision]);
  const published=mode==='public'&&workspace?.visibility==='public'&&workspace.can_edit===false&&workspace.tenant.slug===tenantSlug&&workspace.knowledge?workspace:null;
  const publishedTenantId=published?.tenant.id??null,publishedRevision=published?.revision??null;
  useEffect(()=>{
    if(mode!=='public')return;
    onPublicKnowledgeAvailability?.(publishedTenantId&&publishedRevision?{tenantSlug,tenantId:publishedTenantId,revision:publishedRevision}:null);
  },[mode,tenantSlug,publishedTenantId,publishedRevision,onPublicKnowledgeAvailability]);
  // While this published reader is the page's content, the floating widget keeps
  // its launcher but does not raise an unsolicited greeting over the reading area.
  // The widget reads this attribute and event (ChatWidgetInner); a shared module
  // would add a chunk to the offline shell, so the page itself carries the signal.
  // It is announced from the first load too: a launcher that shows up for the
  // seconds the reader takes to arrive, and then leaves, reads as a glitch.
  const readerOnPage=mode==='public'&&((!workspace&&!error)||Boolean(publishedTenantId&&publishedRevision));
  useEffect(()=>{
    if(!readerOnPage)return;
    const root=document.documentElement,announce=()=>window.dispatchEvent(new Event('chatboc:embedded-institutional-reader'));
    root.dataset.embeddedInstitutionalReader=String(Number(root.dataset.embeddedInstitutionalReader??0)+1);announce();
    return()=>{
      const left=Number(root.dataset.embeddedInstitutionalReader??1)-1;
      if(left>0)root.dataset.embeddedInstitutionalReader=String(left);else delete root.dataset.embeddedInstitutionalReader;
      announce();
    };
  },[readerOnPage]);
  const captureRequestFocus=(seq:number,origin:HTMLElement|null,fromReview=false)=>{
    if(frame.current!==null){cancelAnimationFrame(frame.current);frame.current=null;}
    const focused=document.activeElement;
    requestFocus.current=origin?.isConnected?{seq,origin,owned:focused===origin||focused===document.body,moved:false,disabledBlur:false,choiceRetiring:false,reviewCloseBlur:false,transferredPage:null,retiringPageOrigin:false,review:fromReview,completed:false}:null;
  };
  const focusResult=(seq:number,fallbackToPage=false)=>{
    if(frame.current!==null)cancelAnimationFrame(frame.current);
    frame.current=requestAnimationFrame(()=>{
      if(!active.current||serial.current!==seq||dialog.current)return;
      const request=requestFocus.current;requestFocus.current=null;frame.current=null;
      if(!request||request.seq!==seq||!request.owned||request.moved)return;
      const focused=document.activeElement;
      if(focused!==request.origin&&(focused!==document.body||(request.origin.isConnected&&!request.disabledBlur&&!request.reviewCloseBlur&&!request.retiringPageOrigin)))return;
      const target=heading.current?.isConnected?heading.current:fallbackToPage?pageHeading.current:null;
      if(!target?.isConnected)return;
      if(reading.current)reading.current.scrollTop=0;
      target.focus({preventScroll:true});showAnswer(target,servicesLayout);
    });
  };
  const restoreReviewFocus=()=>{
    if(!active.current)return;
    const target=!returnToHeading.current&&reviewTrigger.current?.isConnected?reviewTrigger.current:pageHeading.current;
    const request=requestFocus.current;
    if(returnToHeading.current){
      if(!request?.review||request.seq!==serial.current)return;
      request.review=false;
      if(request.completed)requestFocus.current=null;
      const focused=document.activeElement;
      if(!request.owned||request.moved||(focused!==request.origin&&(focused!==document.body||(request.origin.isConnected&&!request.reviewCloseBlur))))return;
      // Closing our confirmation dialog transfers its owned focus; it is not
      // the user voluntarily moving to another task during the pending write.
      if(target?.isConnected){request.origin=target;if(target===pageHeading.current)request.transferredPage=target;}
    }
    target?.focus({preventScroll:true});
  };
  const cancelReview=()=>{review.current=null;dialog.current=null;setPending(null);};
  const openReview=(value:KnowledgeReview,origin:HTMLElement)=>{
    if(!workspace?.can_edit||mode!=='admin'||locked.current||dialog.current)return;
    returnToHeading.current=false;reviewTrigger.current=origin;review.current=value;dialog.current='review';setPending(value);
  };
  const changeSources=(open:boolean)=>{
    if(open&&(locked.current||dialog.current))return;
    dialog.current=open?'sources':null;setShowSources(open);
  };
  const cleanupPrintState=()=>{
    const root=assistantRoot.current;
    if(root){
      delete root.dataset.printingNode;
      for(const article of root.querySelectorAll<HTMLElement>('article[data-print-target]'))delete article.dataset.printTarget;
    }
    for(const item of printOpenedDetails.current.splice(0))item.open=false;
  };
  const syncPrintTimestamp=()=>{
    const now=new Date();
    if(printTimeRef.current){
      printTimeRef.current.dateTime=now.toISOString();
      printTimeRef.current.textContent=formatInstitutionalPrintDate(now);
    }
    setPrintDate(now);
  };
  const preparePrintState=(targetNodeId?:string)=>{
    cleanupPrintState();
    syncPrintTimestamp();
    const root=assistantRoot.current;
    if(!root)return;
    const articles:HTMLElement[]=Array.from(root.querySelectorAll<HTMLElement>('article.institutional-assistant__answer'));
    if(targetNodeId){
      root.dataset.printingNode=targetNodeId;
      for(const article of articles){
        if(article.dataset.nodeId===targetNodeId)article.dataset.printTarget='true';
      }
    }
    const targetArticles=targetNodeId?articles.filter(article=>article.dataset.nodeId===targetNodeId):articles;
    for(const article of targetArticles){
      const citations:HTMLDetailsElement[]=Array.from(article.querySelectorAll<HTMLDetailsElement>('details.institutional-assistant__citations'));
      for(const details of citations){
        if(!details.open){
          details.open=true;
          printOpenedDetails.current.push(details);
        }
      }
    }
  };
  const printNode=(nodeId:string)=>{
    preparePrintState(nodeId);
    window.print();
  };
  useEffect(()=>{
    const onBeforePrint=()=>{
      syncPrintTimestamp();
      if(!assistantRoot.current?.dataset.printingNode)preparePrintState();
    };
    const onAfterPrint=()=>{cleanupPrintState();};
    window.addEventListener('beforeprint',onBeforePrint);
    window.addEventListener('afterprint',onAfterPrint);
    return()=>{
      window.removeEventListener('beforeprint',onBeforePrint);
      window.removeEventListener('afterprint',onAfterPrint);
      cleanupPrintState();
    };
  },[]);
  const current=nodes.at(-1)?.id??topic.at(-1)?.id??sourceNavigation?.originNodeId??workspace?.knowledge?.start??'';
  const load=async(recovery=false,origin:HTMLElement|null=null)=>{
    if(recovery&&(!active.current||locked.current||dialog.current))return;
    cleanupPrintState();
    recoveryFocus.current=null;setSourceNavigation(null);if(mode==='public')onPublicKnowledgeState?.('loading');
    const seq=++serial.current;captureRequestFocus(seq,recovery?origin:null);locked.current=true;setBusy(true);setError(false);setErrorStatus(null);setFailedAnswer(null);setNodes([]);setTopic([]);setPresentation('answer');setPending(null);review.current=null;dialog.current=null;setShowSources(false);
    try{const data=await loadWorkspace(tenantSlug,mode);if(active.current&&serial.current===seq){
      let initialNodes=data.knowledge?[data.knowledge.initial]:[];
      let initialPresentation:InstitutionalPresentationMode=mode==='public'&&data.knowledge&&data.revision
        ?institutionalPresentationMode({tenant:data.tenant,revision:data.revision,nodes:[data.knowledge.initial]},institutionalInitialMenuContext(data,tenantSlug)):'answer';
      const requestedNode=mode==='public'&&data.knowledge&&data.revision&&typeof window!=='undefined'
        ?new URLSearchParams(window.location.search).get('tema')?.trim()??'':'';
      if(requestedNode&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(requestedNode)&&requestedNode!==data.knowledge!.start){
        try{
          const deepAnswer=await askWorkspace(data,'public',{node_id:requestedNode});
          if(active.current&&serial.current===seq&&!isKnowledgeSourceNavigation(deepAnswer)&&deepAnswer.nodes.length>0){
            initialNodes=deepAnswer.nodes;
            initialPresentation='answer';
          }
        }catch{
          // Invalid or retired node in shared URL falls back to the published start menu.
        }
      }
      if(active.current&&serial.current===seq){
        if(recovery)recoveryFocus.current=seq;
        if(mode==='public')onPublicKnowledgeState?.(
          data.visibility==='public'&&data.can_edit===false&&data.tenant.slug===tenantSlug&&Boolean(data.knowledge)
            ?'published':'unavailable',
        );
        setWorkspace(data);setLastUi(data.ui);setNodes(initialNodes);setPresentation(initialPresentation);setAsked('');setUncovered(false);
        // The page that shows this assistant can name the service in its tab title.
        if(mode==='public'&&typeof window!=='undefined')window.dispatchEvent(new CustomEvent('chatboc:assistant-ready',{detail:{name:data.tenant?.name??'',localities:data.knowledge?.localities??[],topics:data.knowledge?.topics??[]}}));
      }
    }}
    catch(cause){if(active.current&&serial.current===seq){setError(true);setWorkspace(null);const status=cause&&typeof cause==='object'&&'status' in cause?cause.status:null;if(mode==='public')onPublicKnowledgeState?.(status===404?'unavailable':'error');setErrorStatus(status===401||status===403?status:null);}}
    finally{if(active.current&&serial.current===seq){setBusy(false);locked.current=false;}}
  };
  useLayoutEffect(()=>{
    const seq=recoveryFocus.current;if(seq===null||busy)return;
    recoveryFocus.current=null;
    if(!workspace||!active.current||serial.current!==seq||dialog.current)return;
    focusResult(seq,true);
  },[busy,workspace,nodes]);
  useEffect(()=>{
    const trackFocus=(event:FocusEvent)=>{
      const request=requestFocus.current;
      if(request&&event.target!==request.origin&&event.target!==document.body)request.moved=true;
    };
    const trackBlur=(event:FocusEvent)=>{
      const request=requestFocus.current;
      if(!request||event.target!==request.origin||!request.origin.isConnected)return;
      // Chromium blurs a retained form control when our pending request disables
      // it. Record that exact transition; BODY alone never establishes ownership.
      if(request.owned&&!request.moved&&(event.relatedTarget===null||event.relatedTarget===document.body)){
        if(request.origin.matches(':disabled')){request.disabledBlur=true;return;}
        // The public query box stays in place while the answer loads; Chromium may
        // drop its focus after re-enabling it. Losing focus to nothing is not the
        // person moving elsewhere (screen-reader review, TDF).
        // Leaving it on purpose needs a key or the pointer, which are tracked as moving.
        if(mode==='public'&&request.origin===composerInput.current){request.disabledBlur=true;return;}
        // React cleared this exact focused choice ref before Chromium blurs
        // its still-connected outgoing control during the busy render.
        if(request.choiceRetiring&&document.activeElement===document.body)return;
        // Our confirmation closes a portalled dialog while its enabled control
        // can still be connected during the closing animation.
        if(request.review&&returnToHeading.current&&dialog.current===null){request.reviewCloseBlur=true;return;}
        // The rejected write replaces our heading with an alert. React clears
        // its ref before Chromium blurs the still-connected outgoing element.
        if(request.retiringPageOrigin&&request.transferredPage===request.origin&&pageHeading.current!==request.origin)return;
      }
      request.moved=true;
    };
    const trackNavigation=()=>{const request=requestFocus.current;if(request&&!request.review)request.moved=true;};
    const trackKeyboard=(event:KeyboardEvent)=>{
      if(['Tab','Escape','PageDown','PageUp','Home','End','ArrowDown','ArrowUp'].includes(event.key))trackNavigation();
    };
    document.addEventListener('focusin',trackFocus);document.addEventListener('focusout',trackBlur);active.current=true;void load();
    document.addEventListener('pointerdown',trackNavigation,true);document.addEventListener('wheel',trackNavigation,{capture:true,passive:true});document.addEventListener('keydown',trackKeyboard,true);
    return()=>{active.current=false;serial.current++;requestFocus.current=null;document.removeEventListener('focusin',trackFocus);document.removeEventListener('focusout',trackBlur);document.removeEventListener('pointerdown',trackNavigation,true);document.removeEventListener('wheel',trackNavigation,true);document.removeEventListener('keydown',trackKeyboard,true);if(frame.current!==null)cancelAnimationFrame(frame.current);};
  },[]);
  const localities=useMemo(()=>mode==='public'?workspace?.knowledge?.localities??[]:[],[mode,workspace]);
  const [locality,setLocality]=useState<string|null>(null);
  const [helpLines,setHelpLines]=useState<HelpLine[]|null>(null);
  const [zoneView,setZoneView]=useState<{zones:Zone[];topic:string;zone:Zone|null}|null>(null);
  const [turnosView,setTurnosView]=useState<{agendas:PublicAgenda[];ui:TurnosUi}|null>(null);
  const localityRef=useRef<string|null>(null);
  useEffect(()=>{const stored=readInstitutionalLocality(tenantSlug,localities);localityRef.current=stored;setLocality(stored);},[tenantSlug,localities]);
  const chooseLocality=(label:string|null)=>{localityRef.current=label;setLocality(label);rememberInstitutionalLocality(tenantSlug,label);};
  const navigate=async(id:string,text?:string,origin:HTMLElement|null=null,requestedPresentation:InstitutionalPresentationMode='answer')=>{
    if(!workspace||locked.current||dialog.current)return;const currentWorkspace=workspace;
    cleanupPrintState();
    locked.current=true;setBusy(true);setError(false);setFailedAnswer(null);setShowSources(false);setSourceNavigation(null);const seq=++serial.current;captureRequestFocus(seq,origin);
    try{const response=await askWorkspace(currentWorkspace,mode,{node_id:id,...(text?{question:text,...(mode==='public'&&localityRef.current?{locality:localityRef.current}:{})}:{})});
      if(active.current&&serial.current===seq){
        // An uncovered question, or the source catalog opened from it, keeps the topic.
        const keepsTopic=isKnowledgeSourceNavigation(response)||Boolean(text)&&!response.nodes.length;
        setTopic(keepsTopic?(nodes.length?nodes:topic):[]);setNodes(response.nodes);
        setEasyReadRequest(!isKnowledgeSourceNavigation(response)&&response.easy_read_requested===true&&response.nodes.length===1
          ?{nodeId:response.nodes[0].id,token:seq}:null);
        // A typed menu command is exact navigation (no selection was performed):
        // returning to the published start restores the same layout as Home.
        const typedNavigation=Boolean(text)&&!isKnowledgeSourceNavigation(response)&&(response as {selection_performed?:unknown}).selection_performed===false;
        const nextPresentation=(requestedPresentation==='initial-menu'||typedNavigation)&&mode==='public'?institutionalPresentationMode(response,institutionalInitialMenuContext(currentWorkspace,tenantSlug)):'answer';
        setPresentation(nextPresentation);
        setSourceNavigation(isKnowledgeSourceNavigation(response)?{...response,originNodeId:id}:null);
        setAsked(typedNavigation&&nextPresentation==='initial-menu'?'':text??'');if(text)setQuestion('');setUncovered(!isKnowledgeSourceNavigation(response)&&!response.nodes.length);focusResult(seq);}}
    catch(cause){if(active.current&&serial.current===seq){
      setError(true);
      const status=cause&&typeof cause==='object'&&'status' in cause?cause.status:null;
      if(status===503)setFailedAnswer({id,text,revision:currentWorkspace.revision,tenantId:currentWorkspace.tenant.id});
      else {setWorkspace(null);setNodes([]);setTopic([]);setFailedAnswer(null);}
      focusResult(seq);
    }}
    finally{if(active.current&&serial.current===seq){setBusy(false);locked.current=false;}}
  };
  const retryAnswer=(event:React.MouseEvent<HTMLButtonElement>)=>{
    if(failedAnswer&&workspace&&failedAnswer.revision===workspace.revision&&failedAnswer.tenantId===workspace.tenant.id)
      void navigate(failedAnswer.id,failedAnswer.text,event.currentTarget);
    else void load(true,event.currentTarget);
  };
  // The address follows the answer on screen: the browser's Back returns to the previous answer
  // instead of leaving the site, an answer can be bookmarked or shared, and the tab says which
  // answer it is. Not inside another page's frame: there the address belongs to that page.
  const addressSync=mode==='public'&&typeof window!=='undefined'&&window.self===window.top;
  const navigateRef=useRef(navigate);navigateRef.current=navigate;
  const titleBeforeAnswer=useRef<string|null>(null);
  const startId=workspace?.knowledge?.start??null;
  const shownAnswerId=!startId||busy||error||sourceNavigation||nodes.length!==1?null:(nodes[0].id===startId?'':nodes[0].id);
  const shownAnswerTitle=shownAnswerId?nodes[0].title:'';
  const organizationName=workspace?.tenant.name??'';
  useEffect(()=>{
    if(!addressSync||shownAnswerId===null)return;
    const url=new URL(window.location.href);
    if((url.searchParams.get('tema')??'')!==shownAnswerId){
      if(shownAnswerId)url.searchParams.set('tema',shownAnswerId);else url.searchParams.delete('tema');
      window.history.pushState(window.history.state,'',url.pathname+url.search+url.hash);
    }
    if(shownAnswerId){
      if(titleBeforeAnswer.current===null)titleBeforeAnswer.current=document.title;
      document.title=organizationName?`${shownAnswerTitle} · ${organizationName}`:shownAnswerTitle;
    }else if(titleBeforeAnswer.current!==null){document.title=titleBeforeAnswer.current;titleBeforeAnswer.current=null;}
  },[addressSync,shownAnswerId,shownAnswerTitle,organizationName]);
  useEffect(()=>()=>{if(titleBeforeAnswer.current!==null)document.title=titleBeforeAnswer.current;},[]);
  useEffect(()=>{
    if(!addressSync||!startId)return undefined;
    const onHistory=()=>{
      const wanted=new URLSearchParams(window.location.search).get('tema')?.trim()??'';
      const target=wanted&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(wanted)?wanted:startId;
      if(shownAnswerId!==null&&(shownAnswerId||startId)===target)return;
      void navigateRef.current(target,undefined,null,target===startId?'initial-menu':'answer');
    };
    window.addEventListener('popstate',onHistory);
    return()=>window.removeEventListener('popstate',onHistory);
  },[addressSync,startId,shownAnswerId]);
  const importFile=async(event:React.ChangeEvent<HTMLInputElement>)=>{
    const file=event.target.files?.[0];event.target.value='';
    if(!file||!workspace?.can_edit||mode!=='admin'||locked.current||dialog.current)return;
    if(file.size>1_000_000){setFailedAnswer(null);setError(true);return;}
    const seq=++serial.current;captureRequestFocus(seq,reviewTrigger.current);locked.current=true;setBusy(true);setError(false);setFailedAnswer(null);
    try{
      const bundle=JSON.parse(await file.text());
      if(active.current&&serial.current===seq){
        const value:KnowledgeReview={operation:'import',bundle,filename:file.name};
        returnToHeading.current=false;review.current=value;dialog.current='review';setPending(value);
      }
    }catch{if(active.current&&serial.current===seq){setError(true);focusResult(seq);}}
    finally{if(active.current&&serial.current===seq){setBusy(false);locked.current=false;}}
  };
  const confirm=async()=>{
    if(!workspace?.can_edit||mode!=='admin'||!review.current||locked.current)return;
    const previous=workspace;locked.current=true;setBusy(true);setError(false);setFailedAnswer(null);setSourceNavigation(null);const op=review.current;returnToHeading.current=true;review.current=null;dialog.current=null;setPending(null);setNodes([]);setTopic([]);const seq=++serial.current;
    const focused=document.activeElement;
    captureRequestFocus(seq,focused instanceof HTMLElement&&focused.closest('.institutional-assistant-dialog--review')?focused:null,true);
    try{const receipt=await changeWorkspace(previous,op.operation,op.bundle);if(!active.current||serial.current!==seq)return;const fresh=await loadWorkspace(tenantSlug,mode);
      if(receipt.revision!==fresh.revision||receipt.visibility!==fresh.visibility)throw new Error('knowledge_write_unconfirmed');
      if(active.current&&serial.current===seq){
        setWorkspace(fresh);setLastUi(fresh.ui);setNodes(fresh.knowledge?[fresh.knowledge.initial]:[]);setAsked('');setUncovered(false);
        const request=requestFocus.current;
        if(request?.seq===seq){request.completed=true;if(!request.review)requestFocus.current=null;}
      }}
    catch{if(active.current&&serial.current===seq){
      const request=requestFocus.current;
      if(request?.seq===seq&&request.transferredPage===request.origin&&request.origin===pageHeading.current)request.retiringPageOrigin=true;
      setError(true);setWorkspace(null);focusResult(seq);
    }}
    finally{if(active.current&&serial.current===seq){setBusy(false);locked.current=false;}}
  };
  if(!workspace){
    // With no connection, what the person kept on this device is still there to read.
    const kept=mode==='public'&&!errorStatus?<InstitutionalSavedAnswers tenant={tenantSlug} labels={(lastUi??{}) as Record<string,string|undefined>} offline/>:null;
    if(error&&lastUi)return <section className="institutional-assistant"><div className="institutional-assistant__notice" ref={element=>{heading.current=element;}} role="alert" tabIndex={-1}><p>{lastUi.error}</p><button type="button" disabled={busy} onClick={event=>void load(true,event.currentTarget)}>{lastUi.retry}</button></div>{kept}</section>;
    if(error)return <><div role="alert"><ViewState status={errorStatus?'denied':'error'} title={errorStatus?'No tenés acceso al conocimiento de esta organización':'No pudimos cargar el conocimiento'}
      action={<Button variant="outline" disabled={busy} onClick={event=>void load(true,event.currentTarget)}>Reintentar</Button>}/></div>{kept?<section className="institutional-assistant">{kept}</section>:null}</>;
    return <div role="status"><ViewState status="loading" title="Cargando conocimiento"/></div>;
  }
  const ui=workspace.ui,knowledge=workspace.knowledge;
  const shareLabels=resolveInstitutionalShareLabels(ui);
  const noAnswerLabels=resolveInstitutionalNoAnswerLabels(ui);
  const publicLogo=mode==='public'&&publicIdentity?.tenantId===workspace.tenant.id&&publicIdentity.tenantSlug===workspace.tenant.slug
    ?safeInstitutionLogo(publicIdentity.logoUrl):null;
  // In the private console the header carries the organization's own mark when the page knows it.
  const headerLogo=mode==='public'?publicLogo:safeInstitutionLogo(adminLogo??null);
  const context=nodes.length?nodes:uncovered?topic:[];
  // The notice names the topic only for a single topic node, with wording sent by the server.
  const topicNode=!nodes.length&&knowledge&&topic.length===1&&topic[0].id!==knowledge.start?topic[0]:null;
  const topicNotice=topicNode?ui[topicNode.actions.length?'unknown_in_topic':'unknown_in_topic_no_options']:undefined;
  const uncoveredText=topicNode&&typeof topicNotice==='string'&&topicNotice.includes('{title}')
    ?topicNotice.replace('{title}',()=>topicNode.title):ui.unknown;
  const showNoAnswerFallback=Boolean(uncovered&&!busy&&!error&&knowledge&&workspace.visibility==='public');
  const initialMenuActions=knowledge?.initial.actions??[];
  const initialActionKeys=new Set(initialMenuActions.map(action=>`${action.target}\0${action.label}`));
  const actions=(showNoAnswerFallback
    ?(topicNode?topicNode.actions.filter(action=>!initialActionKeys.has(`${action.target}\0${action.label}`)):[])
    :context.flatMap(n=>n.actions)
  ).filter((a,i,list)=>list.findIndex(b=>b.target===a.target&&b.label===a.label)===i);
  const focusComposer=()=>{
    const input=composerInput.current;
    if(!input?.isConnected)return;
    input.focus();
    input.scrollIntoView?.({block:'nearest',behavior:'auto'});
  };
  const initialMenu=presentation==='initial-menu';
  const choices=!busy&&!error?<InstitutionalChoices actions={actions} navigation={readInstitutionalChoiceNavigation(ui)} responseIdentity={context}
    disabled={Boolean(pending)||showSources} className="institutional-assistant__choices"
    renderChoice={action=>{
      const label=institutionalChoiceLabel(action.label);
      // A short title to scan; what each acronym means stays readable right below it.
      const meanings=mode==='public'?cardAcronyms(label.words,nodes.flatMap(node=>readKnowledgeAcronyms(node.acronyms))):[];
      let renderedChoice:HTMLButtonElement|null=null;
      return <button type="button" key={`${action.target}:${action.label}`} disabled={Boolean(pending)} ref={element=>{
        const request=requestFocus.current;
        if(!element&&request?.origin===renderedChoice&&request.seq===serial.current&&request.owned&&!request.moved&&document.activeElement===renderedChoice)request.choiceRetiring=true;
        if(element&&request?.origin===element)request.choiceRetiring=false;
        renderedChoice=element;
      }} onClick={event=>navigate(action.target,undefined,event.currentTarget)}>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {/* Public cards hide the shortcut number visually (still typed in the chat). */}
          {mode==='public'?null:<><span className="inline-flex min-w-[1.5em] shrink-0 justify-center font-semibold tabular-nums">{action.code}</span>{' '}</>}
          {pictogramFor(label.emoji)?<img src={pictogramFor(label.emoji)!} alt="" aria-hidden="true" loading="lazy" className="institutional-assistant__picto shrink-0"/>:null}
          {label.emoji?<><span aria-hidden="true" className="institutional-assistant__pictogram shrink-0">{label.emoji}</span>{' '}</>:null}<span className="min-w-0">{label.words}{meanings.length?<>{' '}<small className="institutional-assistant__meaning">{meanings.map(({acronym,expansion})=>
            <span key={acronym}>{acronym}: {expansion.trim()}</span>)}</small></>:null}</span>{mentionsLocality(label.words,locality)?<span className="institutional-assistant__your-place">Tu ciudad</span>:null}
        </span><ChevronRight size={16} aria-hidden="true"/>
      </button>;
    }}/>:null;
  const topicNavigation=<nav aria-label={ui.topics}>{knowledge?.topics.map(item=><button type="button" key={item.id} disabled={busy||Boolean(pending)} aria-current={current===item.id?'page':undefined} onClick={event=>navigate(item.id,undefined,event.currentTarget)}><span>{item.label}</span><ChevronRight size={15} aria-hidden="true"/></button>)}</nav>;
  const runVoiceCommand=(command:VoiceAction)=>{
    const origin=composerInput.current;
    if(command.kind==='choice')navigate(command.target,undefined,origin);
    else if(command.kind==='home'){if(knowledge)navigate(knowledge.start,undefined,origin,'initial-menu');}
    else if(command.kind==='ask-again')focusComposer();
    else assistantRoot.current?.querySelector<HTMLButtonElement>('.institutional-assistant__reading article .institutional-response-audio button')?.click();
  };
  const hero=mode==='public'&&servicesLayout&&initialMenu&&Boolean(knowledge);
  const composer=knowledge?<form className="institutional-assistant__composer" id="consulta" role="search" aria-label="Consultar al asistente" onSubmit={event=>{
    event.preventDefault();const submitter=(event.nativeEvent as SubmitEvent).submitter;
    const input=composerInput.current??event.currentTarget.querySelector('textarea');
    const origin=(submitter instanceof HTMLElement&&document.activeElement===submitter)?submitter
      :document.activeElement===input?input:submitter instanceof HTMLElement?submitter:null;
    // «Ayuda», «emergencia»: the organization's phones, when it loaded any; otherwise the question follows its usual path.
    if(mode==='public'&&asksForHelpLines(question.trim())){const typed=question.trim();
      void readHelpLines(tenantSlug).then(lines=>{if(lines.length){setZoneView(null);setTurnosView(null);setHelpLines(lines);setQuestion('');}else void navigate(current,typed,origin);});return;}
    // «Recolección Centro»: what the organization does in that zone and when, where it loaded its zones.
    if(mode==='public'&&zoneQuestion(question.trim())){const typed=question.trim();
      void readZoneCalendar(tenantSlug).then(zones=>{const found=zoneAnswer(zones,typed);
        if(found){setHelpLines(null);setTurnosView(null);setZoneView({zones,...found});setQuestion('');}else void navigate(current,typed,origin);});return;}
    // «Turno»: where to book, for an organization that offers appointments; otherwise the question follows its usual path.
    if(mode==='public'&&asksForAppointments(question.trim())){const typed=question.trim();
      void readAppointments(tenantSlug).then(found=>{if(found.agendas.length){setHelpLines(null);setZoneView(null);setTurnosView(found);setQuestion('');}else void navigate(current,typed,origin);});return;}
    setHelpLines(null);setZoneView(null);setTurnosView(null);
    if(question.trim())void navigate(current,question.trim(),origin);
    else{setEmptyHint(true);input?.focus();}
  }}>
    <label htmlFor={`knowledge-question-${questionId}`}>{ui.question}</label><div><Search size={19} aria-hidden="true"/><textarea ref={composerInput} id={`knowledge-question-${questionId}`} rows={2} autoComplete="off" maxLength={1800} value={question}
      aria-describedby={emptyHint?`knowledge-question-hint-${questionId}`:undefined}
      onChange={event=>{setQuestion(event.target.value);setEmptyHint(false);if(failedAnswer){setFailedAnswer(null);setError(false);}}} placeholder={ui.placeholder} disabled={busy||Boolean(pending)}
      onKeyDown={event=>{
        if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing&&event.nativeEvent.keyCode!==229){
          event.preventDefault();if(question.trim())void navigate(current,question.trim(),event.currentTarget);
        }
      }}/>

    {mode==='public'?<DictationControl disabled={busy||Boolean(pending)} onText={text=>{
      // A spoken command is done, not written; anything else is sent as the question.
      const command=voiceCommand(text,actions.map(action=>({code:action.code,label:action.label,target:action.target})));
      if(command){runVoiceCommand(command);return;}
      setQuestion(previous=>`${previous.trim()?`${previous.trim()} `:''}${text}`.slice(0,1800));composerInput.current?.focus();
      // Dictating ends when the person stops talking: the question goes out by itself (TDF, 9/12).
      window.setTimeout(()=>composerInput.current?.form?.requestSubmit(),0);
    }}/>:null}
    {/* Always looks active: with nothing written it explains what to do instead of looking disabled. */}
    <button type="submit" className="institutional-assistant__primary" disabled={busy||error||Boolean(pending)} aria-label={ui.send}><ArrowUp size={21} aria-hidden="true"/>{servicesLayout?<span>{ui.send}</span>:null}</button></div>
    {emptyHint?<p id={`knowledge-question-hint-${questionId}`} role="status" className="mt-2 text-base">Escribí tu consulta (o tocá Dictar) y después Consultar.</p>:null}</form>:null;
  const utilities=<div className="institutional-assistant__utilities">{!servicesLayout?<button type="button" aria-label={ui.large_text} aria-pressed={large} onClick={()=>{rememberInstitutionalLargeText(!large);setLocalLarge(!large);}}><Type size={19} aria-hidden="true"/><span>{ui.large_text}</span></button>:null}
        <button ref={sourcesTrigger} type="button" disabled={busy||!knowledge||Boolean(pending)} onClick={event=>{sourcesReturnFocus.current=event.currentTarget;setHighlightedSourceId(null);changeSources(true);}} aria-label={ui.sources} aria-haspopup="dialog" aria-expanded={showSources}><BookOpen size={17} aria-hidden="true"/><span>{ui.sources}</span></button></div>;
  const metricsPanel=mode==='admin'&&typeof ui.question_metrics==='string'&&ui.question_metrics.trim()?<KnowledgeQuestionMetricsPanel workspace={workspace}
    label={ui.question_metrics} startOpen={showBoard} hideToggle={enSolapas} onOpenNode={(id,origin)=>{setParteElegida('respuestas');void navigate(id,undefined,origin);}}/>:null;
  // The team's page shows one job at a time. Every part stays in place, so nothing typed is lost by looking at another.
  const partes:{id:ParteDelPanel;label:string;icon:typeof Type}[]=enSolapas?[
    ...(metricsPanel?[{id:'tablero' as const,label:ui.tab_board??'Tablero',icon:BarChart3}]:[]),
    {id:'respuestas',label:ui.tab_answers??'Respuestas',icon:MessageSquare},
    ...(workspace.can_edit?[{id:'datos' as const,label:ui.tab_data??'Datos para vecinos',icon:MapPin},{id:'control' as const,label:ui.tab_control??'Revisión e informes',icon:ClipboardCheck},
      {id:'whatsapp' as const,label:ui.tab_whatsapp??'WhatsApp',icon:MessageCircle}]:[]),
  ]:[];
  const parte=partes.some(item=>item.id===parteElegida)?parteElegida!:partes[0]?.id??'respuestas';
  const panelId=`knowledge-parts-${questionId}`;
  const enParte=(id:ParteDelPanel,content:React.ReactNode)=>enSolapas?<div hidden={parte!==id} className={id==='respuestas'||id==='tablero'?undefined:'institutional-assistant__part'}>{content}</div>:content;
  const battery=mode==='admin'&&BATTERY_UI_KEYS.every(key=>typeof ui[key]==='string'&&ui[key].trim())?<KnowledgeTestBatteryPanel workspace={workspace} tarjeta={enSolapas}/>:null;
  return <section ref={assistantRoot} className={`institutional-assistant${mode==='public'?' institutional-assistant--public':''}${servicesLayout?' institutional-assistant--services':''}${large?' institutional-assistant--large':''}${initialMenu?' institutional-assistant--initial-menu':''}${partes.length>1?' institutional-assistant--parts':''}`} data-testid="institutional-assistant" data-institutional-presentation={presentation} aria-label={ui.heading}>
    <header className="institutional-assistant__header">
      <div className="institutional-assistant__identity"><InstitutionalIdentityMark key={`${workspace.tenant.id}:${headerLogo??''}`} logo={headerLogo} name={workspace.tenant.name}/>
        <div><p>{workspace.tenant.name}</p><PageHeading ref={pageHeading} tabIndex={-1}>{ui.heading}</PageHeading></div></div>
      {mode!=='public'?utilities:null}
    </header>
    {partes.length>1?<div className="institutional-assistant__parts"><SolapasPanel nombre={ui.heading} solapas={partes} activa={parte} onCambiar={id=>setParteElegida(id as ParteDelPanel)} panelId={panelId}/></div>:null}
    <div {...(partes.length>1?{id:panelId,role:'tabpanel','aria-labelledby':idSolapa(panelId,parte)}:{})}>
    {showBoard?enParte('tablero',metricsPanel):null}
    {enParte('respuestas',<>
    <div className="institutional-assistant__body">
      {mode==='admin'?<aside className="institutional-assistant__sidebar"><p className="institutional-assistant__eyebrow">{ui.topics}</p>
        {topicNavigation}
        {knowledge?<div className="institutional-assistant__version"><span>{ui.version} {knowledge.version}</span><span>{ui[workspace.visibility]??workspace.visibility}</span></div>:null}
        {workspace.can_edit?<div className="institutional-assistant__management"><input ref={upload} type="file" accept="application/json,.json" onChange={importFile} hidden/>
          <button type="button" disabled={busy} onClick={event=>{reviewTrigger.current=event.currentTarget;upload.current?.click();}}><Plus size={16} aria-hidden="true"/>{ui.import}</button>
          {knowledge?<button type="button" disabled={busy||error||Boolean(pending)} onClick={event=>openReview({operation:workspace.visibility==='public'?'retire':'publish'},event.currentTarget)}>{workspace.visibility==='public'?ui.retire:ui.publish}</button>:null}</div>:null}
      </aside>:null}
      <div className="institutional-assistant__conversation">
        {/* Home of the published assistant: the question it answers, in large type, and the search
            right beside it with the city. Asking stays the first thing in reading order. */}
        {hero?<div className="institutional-hero">
          <div className="institutional-hero__copy">
            <p className="institutional-hero__kicker">{workspace.tenant.name}</p>
            <p className="institutional-hero__title">¿Qué trámite o información <span>estás buscando?</span></p>
            <p className="institutional-hero__lead">Escribí o dictá tu consulta, o elegí un tema. Cada respuesta sale de información publicada y muestra sus fuentes.</p>
          </div>
          <div className="institutional-hero__card">
            <p className="institutional-hero__card-title">Búsqueda rápida</p>
            {composer}
            <InstitutionalTopicPicker topics={knowledge?.topics??[]} disabled={busy||Boolean(pending)} onOpen={(id,origin)=>void navigate(id,undefined,origin)}/>
            {!busy?<InstitutionalLocality localities={localities} value={locality} disabled={Boolean(pending)} onChange={chooseLocality}/>:null}
          </div>
        </div>:mode==='public'?composer:null}
        {mode==='public'?utilities:null}
        <div className="institutional-assistant__topline"><button type="button" disabled={busy||!knowledge||Boolean(pending)} onClick={event=>knowledge&&navigate(knowledge.start,undefined,event.currentTarget,mode==='public'?'initial-menu':'answer')}><ArrowLeft size={15} aria-hidden="true"/>{ui.home}</button><span>{ui.evidence}</span></div>
        {/* The city comes first: answers depend on it, so it is chosen before asking. */}
        {mode==='public'&&initialMenu&&!busy&&!hero?<InstitutionalLocality localities={localities} value={locality} disabled={Boolean(pending)} onChange={chooseLocality}/>:null}
        {mode!=='public'&&servicesLayout&&initialMenu?composer:null}
        {mode==='public'&&knowledge&&current!==knowledge.start&&context.length>0?<details key={current} className="institutional-assistant__topic-index"><summary>{ui.topics}</summary>{topicNavigation}</details>:null}
        <div ref={reading} className="institutional-assistant__reading" aria-label={ui.answer} role="region" tabIndex={0} aria-busy={busy}>
          {asked?<div className="institutional-assistant__question"><MessageSquare size={16} aria-hidden="true"/><p>{asked}</p></div>:null}
          {busy?<div className="institutional-assistant__loading" role="status"><Loader2 size={22} className="animate-spin" aria-hidden="true"/><p>{ui.loading}</p></div>:null}
          {error?<div ref={element=>{heading.current=element;}} tabIndex={-1} role="alert" className="institutional-assistant__notice"><p>{ui.error}</p><button type="button" disabled={busy} onClick={retryAnswer}>{ui.retry}</button></div>:null}
          {!busy&&!error&&!pending&&!knowledge?<div className="institutional-assistant__empty"><BookOpen size={32} aria-hidden="true"/><H3>{ui.empty}</H3><p>{ui.import_help}</p></div>:null}
          {helpLines?<InstitutionalHelpLines lines={helpLines} onClose={()=>{setHelpLines(null);composerInput.current?.focus();}}/>:null}
          {zoneView?<InstitutionalZoneCalendar zones={zoneView.zones} topic={zoneView.topic} zone={zoneView.zone} onClose={()=>{setZoneView(null);composerInput.current?.focus();}}/>:null}
          {turnosView?<InstitutionalAppointments tenantSlug={tenantSlug} agendas={turnosView.agendas} ui={turnosView.ui} onClose={()=>{setTurnosView(null);composerInput.current?.focus();}}/>:null}
          {uncovered&&!busy&&!error?<p ref={element=>{heading.current=element;}} tabIndex={-1} role="status" className="institutional-assistant__uncovered">{uncoveredText}</p>:null}
          {showNoAnswerFallback?<InstitutionalNoAnswerFallback
            actions={initialMenuActions}
            labels={noAnswerLabels}
            formatChoiceLabel={institutionalChoiceLabel}
            onSelectAction={(action,origin)=>{void navigate(action.target,undefined,origin);}}
            onRewriteQuestion={focusComposer}
            disabled={Boolean(pending)||showSources}
            announcePolite
            showChevron
          />:null}
          {sourceNavigation&&!busy&&!error?<section aria-label={ui.sources} className="institutional-assistant__answer">
            <H3 ref={element=>{heading.current=element;}} tabIndex={-1}>{ui.sources}</H3>
            <p role="status">{sourceNavigation.text}</p>
            <button type="button" className="institutional-assistant__primary" disabled={Boolean(pending)} aria-haspopup="dialog" aria-expanded={showSources}
              onClick={event=>{sourcesReturnFocus.current=event.currentTarget;setHighlightedSourceId(null);changeSources(true);}}><BookOpen size={17} aria-hidden="true"/>{ui.sources}</button>
          </section>:null}
          {(!error||failedAnswer)&&nodes.map((node,index)=>{
            const nodeAcronyms=readKnowledgeAcronyms(node.acronyms);
            const isOpenedAnswer=Boolean(knowledge&&node.id!==knowledge.start);
            const whatsappUrl=isOpenedAnswer?buildInstitutionalWhatsAppUrl({
              title:node.title,
              text:node.text,
              acronyms:nodeAcronyms,
              acronymsLabel:ui.acronyms,
              links:node.links,
              portalUrl:buildInstitutionalPortalUrl(workspace.tenant.slug,node.id),
            }):'';
            return <article key={node.id} data-node-id={node.id} className="institutional-assistant__answer">
            <H3 ref={index===0&&!error?element=>{heading.current=element;}:undefined} tabIndex={-1}>{node.title}</H3>
            {/* How fresh the answer is, right under its title: the day of its last correction or of its version. */}
            {knowledgeUpdatedDay(node.updated_at)?<p className="institutional-assistant__updated"><time dateTime={node.updated_at}>{(typeof ui.updated==='string'&&ui.updated.includes('{date}')?ui.updated:'Actualizado el {date}').replace('{date}',knowledgeUpdatedDay(node.updated_at))}</time></p>:null}
            {initialMenu&&index===0?<section className="institutional-assistant__topics" aria-labelledby={`knowledge-topics-${questionId}`}><H4 id={`knowledge-topics-${questionId}`}>{ui.topics}</H4>{choices}</section>:null}
            <div className="institutional-assistant__prose"><InstitutionalTextBlocks text={node.text} summary={mode==='public'&&Boolean(knowledge)&&node.id!==knowledge?.start}/></div>
            <InstitutionalAcronyms items={nodeAcronyms} label={ui.acronyms}/>
            {mode==='public'&&initialMenu&&index===0?<InstitutionalSavedAnswers tenant={workspace.tenant.slug} labels={ui as Record<string,string|undefined>} currentRevision={workspace.revision}/>:null}
            {mode==='public'&&workspace.revision&&knowledge&&node.id!==knowledge.start&&knowledgeChecklist(node).length?
              <InstitutionalChecklist tenant={workspace.tenant.slug} revision={workspace.revision} nodeId={node.id} title={node.title} items={knowledgeChecklist(node)}
                labels={ui as Record<string,string|undefined>} pageUrl={buildInstitutionalPortalUrl(workspace.tenant.slug,node.id)}/>:null}
            {index===0&&mode==='public'&&!busy&&!error&&!showSources&&workspace.audio_reading&&workspace.revision?
              <div id={servicesLayout?TENANT_READ_ALOUD_TARGET_ID:undefined}><InstitutionalResponseAudio scope={{tenant:workspace.tenant,revision:workspace.revision,nodeIds:nodes.map(node=>node.id)}} copy={workspace.audio_reading} fallbackText={nodes.map(node=>`${node.title}. ${node.text}`).join('\n\n')}/></div>:null}
            {mode==='public'&&workspace.easy_read&&workspace.revision&&knowledge&&node.id!==knowledge.start?
              <InstitutionalEasyRead scope={{tenant:workspace.tenant,revision:workspace.revision,nodeId:node.id}} copy={workspace.easy_read}
                autoOpenToken={easyReadRequest?.nodeId===node.id?easyReadRequest.token:null}/>:null}
            {isOpenedAnswer?
              <div className="institutional-answer-actions" role="group" aria-label={ui.answer}>
                <button type="button" className="institutional-answer-actions__button" data-action="share-whatsapp" data-whatsapp-url={whatsappUrl}
                  onClick={()=>openInstitutionalWhatsAppShare(whatsappUrl)}>
                  <Share2 size={17} aria-hidden="true"/><span>{shareLabels.whatsapp}</span>
                </button>
                <HighlightedReading getRoot={()=>document.querySelector(`[data-node-id="${CSS.escape(node.id)}"] .institutional-assistant__prose`)}/>
                <button type="button" className="institutional-answer-actions__button" data-action="print-answer"
                  onClick={()=>printNode(node.id)}>
                  <Printer size={17} aria-hidden="true"/><span>{shareLabels.print}</span>
                </button>
                {mode==='public'&&workspace.revision?<SaveAnswerButton tenant={workspace.tenant.slug} labels={ui as Record<string,string|undefined>}
                  answer={{id:node.id,title:node.title,text:node.text,revision:workspace.revision,...(node.updated_at?{updated_at:node.updated_at}:{})}}/>:null}
              </div>:null}
            {hero&&index===0?<InstitutionalPlacesMap localities={localities} value={locality} disabled={busy||Boolean(pending)}
              onOpen={(place,origin)=>{chooseLocality(place.label);void navigate(place.target,undefined,origin);}}/>:null}
            {hero&&index===0?<InstitutionalHowItWorks/>:null}
            {node.links.length>0?<div className="institutional-assistant__links">{node.links.map(link=><a key={link.id} href={link.url} target="_blank" rel="noopener noreferrer">{link.label}<ChevronRight size={15} aria-hidden="true"/></a>)}</div>:null}
            {mode==='public'&&workspace?node.sources.filter(isHandoutSource).map(source=>
              <InstitutionalDocumentDownload key={source.id} workspace={workspace} source={source} mode={mode} disabled={busy||Boolean(pending)}/>):null}
            {(()=>{const cited=mode==='public'?node.sources.filter(source=>!isInternalSource(source)):node.sources;return cited.length>0?
            <details className="institutional-assistant__citations" data-a11y-secondary=""><summary><FileText size={15} aria-hidden="true"/>{ui.source_details}</summary>
              {cited.map(source=><div key={source.id}><p>{source.title} {source.pagination!=='logical_snapshot'?<span>· {source.pages?.join(', ')}</span>:null}{knowledgeSourceExternalUrl(source,mode)?<a href={knowledgeSourceExternalUrl(source,mode)!} target="_blank" rel="noopener noreferrer">{source.title}</a>:null}</p>
               <KnowledgeSourceMetadata source={source} compact mode={mode}/>
               <button type="button" disabled={busy||Boolean(pending)} onClick={event=>{sourcesReturnFocus.current=event.currentTarget;setHighlightedSourceId(source.id);changeSources(true);}} aria-haspopup="dialog">Ver fuente<span className="sr-only">: {source.title}</span></button>
               {source.excerpts?.map((quote,i)=><blockquote key={i}><p>{quote.text}</p><cite>{source.title}{source.pagination!=='logical_snapshot'?` · ${quote.page??source.pages?.join(', ')}`:''}</cite></blockquote>)}</div>)}</details>:null;})()}
            {mode==='public'&&workspace.revision&&knowledge&&node.id!==knowledge.start&&node.sources.length>0&&!busy?
              <InstitutionalAnswerFeedback workspace={workspace} nodeId={node.id}/>:null}
            {mode==='public'&&knowledge&&node.id!==knowledge.start?
              <AnswerFooter node={node} logo={publicLogo} organization={workspace.tenant.name} mode={mode}
                contactTopic={knowledge.topics.find(topic=>/contacto|atenci[oó]n|hablar/i.test(topic.label)&&topic.id!==node.id)??null}
                onContact={(id,origin)=>navigate(id,undefined,origin)} disabled={busy||Boolean(pending)}/>:null}
          </article>;})}
          {/* A name and a heading for what comes next: with a screen reader, one key reaches the options. */}
          {!initialMenu&&choices&&actions.length>0?<section className="institutional-assistant__next" aria-labelledby={`knowledge-next-${questionId}`}>
            <H4 id={`knowledge-next-${questionId}`}>{typeof ui.next_options==='string'&&ui.next_options.trim()?ui.next_options:'Opciones para seguir'}</H4>{choices}</section>:(!initialMenu?choices:null)}
          {mode==='public'&&!initialMenu&&!busy&&nodes.length>0?<button type="button" className="institutional-assistant__ask-again" onClick={focusComposer}>
            <Search size={17} aria-hidden="true"/><span>{typeof ui.ask_again==='string'&&ui.ask_again.trim()?ui.ask_again:'Hacer otra consulta'}</span></button>:null}
          {nodes.length>0?<footer className="institutional-assistant__print-footer" aria-hidden="true">
            <p className="institutional-assistant__print-date">Fecha de impresión: <time ref={printTimeRef} dateTime={printDate.toISOString()}>{formatInstitutionalPrintDate(printDate)}</time></p>
            <p className="institutional-assistant__print-disclaimer">{shareLabels.disclaimer}</p>
          </footer>:null}
        </div>
        {mode!=='public'&&(!servicesLayout||!initialMenu)?composer:null}
      </div>
    </div>
    {mode==='admin'&&workspace.can_edit&&nodes.length===1&&!busy&&!pending?<KnowledgeAnswerEditor key={`${workspace.revision}:${nodes[0].id}`} workspace={workspace} node={nodes[0]}
      onSaved={fresh=>{setWorkspace(fresh);setLastUi(fresh.ui);setNodes(fresh.knowledge?[fresh.knowledge.initial]:[]);setTopic([]);setAsked('');setUncovered(false);}}/>:null}
    </>)}
    {enParte('control',<>
    {mode==='admin'&&workspace.can_edit?<KnowledgeContentReview key={`review:${workspace.revision}`} workspace={workspace} onOpenTopic={(id,origin)=>{setParteElegida('respuestas');void navigate(id,undefined,origin);}}
      onSaved={fresh=>{setWorkspace(fresh);setLastUi(fresh.ui);setNodes(fresh.knowledge?[fresh.knowledge.initial]:[]);setTopic([]);setAsked('');setUncovered(false);}}/>:null}
    {mode==='admin'&&workspace.can_edit?<KnowledgeMonthlyReport workspace={workspace}/>:null}
    {enSolapas&&workspace.can_edit?<KnowledgeHistory key={workspace.revision} workspace={workspace}/>:null}
    {enSolapas?battery:null}
    </>)}
    {enParte('datos',mode==='admin'&&workspace.can_edit?<section aria-labelledby={`knowledge-extras-${questionId}`} className="mt-6 rounded-xl border border-border p-4" data-testid="knowledge-extras">
      {/* Three tools that answer with what the team loads. Grouped and named so a team finds them without being told. */}
      <H3 id={`knowledge-extras-${questionId}`} className="flex flex-wrap items-center gap-2 text-base font-semibold">Respuestas listas para tus vecinos
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-100">Nuevo</span></H3>
      <p className="mt-1 text-sm text-muted-foreground">Teléfonos de ayuda, qué pasa en cada zona y turnos para trámites. Responden en la web y por WhatsApp con los datos que cargue tu equipo. Mientras no cargues nada, ninguna respuesta cambia.</p>
      <KnowledgeHelpLines workspace={workspace}/>
      <KnowledgeZoneCalendar workspace={workspace}/>
      <KnowledgeAppointments workspace={workspace}/>
    </section>:null)}
    {!enSolapas&&mode==='admin'&&workspace.can_edit?<KnowledgeHistory key={workspace.revision} workspace={workspace}/>:null}
    {enParte('whatsapp',<>
    {mode==='admin'&&workspace.can_edit?<KnowledgeWhatsAppForm key={`form:${workspace.revision}`} workspace={workspace}/>:null}
    {mode==='admin'&&workspace.can_edit?<KnowledgeAnnouncements workspace={workspace}/>:null}
    </>)}
    </div>
    {enSolapas?null:battery}
    {showBoard?null:metricsPanel}
    <KnowledgeSourceDialog key={`${workspace.tenant.id}:${workspace.revision}`} workspace={workspace} open={showSources} onOpenChange={changeSources} mode={mode} highlightedSourceId={highlightedSourceId} largeText={large}
      restoreFocus={()=>{const target=sourcesReturnFocus.current?.isConnected?sourcesReturnFocus.current:sourcesTrigger.current;if(active.current&&target?.isConnected)target.focus({preventScroll:true});}}/>
    <KnowledgeReviewDialog workspace={workspace} pending={pending} onCancel={cancelReview} onConfirm={()=>void confirm()} restoreFocus={restoreReviewFocus} largeText={large}/>
  </section>;
}
