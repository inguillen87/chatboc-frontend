import React,{useId} from 'react';
import {ChevronRight,PenLine,Phone} from 'lucide-react';
import type {KnowledgeAcronym,KnowledgeNode} from './institutionalAssistantContract';

import {H3} from './niveles';
type TextBlock =
  | {kind:'paragraph'; text:string}
  | {kind:'unordered'; items:{text:string}[]}
  | {kind:'ordered'; items:{text:string; number:number}[]};

/** Recognize explicit list markers without interpreting HTML, links or Markdown. */
function textBlocks(text:string):TextBlock[] {
  const blocks:TextBlock[]=[];
  let current:TextBlock|null=null;
  const flush=()=>{if(current)blocks.push(current);current=null;};
  for(const line of text.split(/\r?\n/)){
    if(!line.trim()){flush();continue;}
    const bullet=/^[•*-][\t ]+(.+)$/.exec(line);
    const ordered=/^([1-9]\d{0,5})[.)][\t ]+(.+)$/.exec(line);
    if(bullet){
      if(current?.kind!=='unordered'){flush();current={kind:'unordered',items:[]};}
      current.items.push({text:bullet[1]});
    }else if(ordered){
      if(current?.kind!=='ordered'){flush();current={kind:'ordered',items:[]};}
      current.items.push({text:ordered[2],number:Number(ordered[1])});
    }else if(current&&current.kind!=='paragraph'&&/^[\t ]+\S/.test(line)){
      // A visibly indented continuation belongs to the preceding list item.
      current.items[current.items.length-1].text+='\n'+line;
    }else{
      if(current?.kind!=='paragraph'){flush();current={kind:'paragraph',text:line};}
      else current.text+='\n'+line;
    }
  }
  flush();
  return blocks;
}

/**
 * Phone numbers and e-mail addresses written in an answer become links, so a
 * reader can call or write with one tap instead of copying digits. Only
 * unambiguous shapes are recognised: an area code with its number, a 0800
 * line, or an address with a domain. The visible text is never changed.
 */
const CONTACT_PATTERN=/([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)|((?:\(0\d{3,4}\)\s?\d{6,7}|0800[ -]\d{3}[ -]\d{4}|\b0?\d{4}-\d{6,7})(?!\d))/g;
export function linkInstitutionalContacts(text:string):React.ReactNode[] {
  const nodes:React.ReactNode[]=[];
  let cursor=0;
  for(const match of text.matchAll(CONTACT_PATTERN)){
    const start=match.index??0;
    if(start>cursor)nodes.push(text.slice(cursor,start));
    const email=match[1]?.replace(/\.$/,'');
    const shown=email??match[2];
    nodes.push(email
      ?<a key={start} href={`mailto:${email}`} className="institutional-assistant__contact-link">{shown}</a>
      :<a key={start} href={`tel:${match[2].replace(/\D/g,'')}`} className="institutional-assistant__contact-link">{shown}</a>);
    cursor=start+shown.length;
  }
  if(cursor<text.length)nodes.push(text.slice(cursor));
  return nodes;
}

/** Both institutional surfaces retain backend copy and render it as safe text. */
export {readInstitutionalLargeText,rememberInstitutionalLargeText} from '@/components/chat/AccessibilityToggle';
const lastText=(block:TextBlock)=>block.kind==='paragraph'?block.text:block.items[block.items.length-1].text;
const blocksLength=(blocks:TextBlock[])=>blocks.reduce((sum,block)=>sum+(block.kind==='paragraph'?block.text.length:(block.items as {text:string}[]).reduce((n,item)=>n+item.text.length,0)),0);
/** How many blocks open the answer: «prepará lo siguiente:» without its list says nothing, so what it announces goes with it. */
function leadLength(blocks:TextBlock[]) {
  let count=1;
  while(count<blocks.length&&/:\s*$/.test(lastText(blocks[count-1])))count+=1;
  return count;
}

/**
 * Summary first: long answers show their first block and a «Ver más» control
 * that reveals the rest in place (no page change, focus stays on the control).
 * A short remainder is not worth a tap: the answer is shown whole.
 */
export function InstitutionalTextBlocks({text,summary=false}:{text:string;summary?:boolean}) {
  const blocks=textBlocks(text);
  const [expanded,setExpanded]=React.useState(false);
  const restId=useId();
  const lead=leadLength(blocks);
  const rest=blocks.slice(lead);
  const collapsible=summary&&blocks.length>2&&text.length>420&&blocksLength(rest)>200;
  const render=(list:TextBlock[],offset=0)=>list.map((block,i)=>renderBlock(block,i+offset));
  if(!collapsible)return <>{render(blocks)}</>;
  return <>
    {render(blocks.slice(0,lead))}
    <div id={restId} hidden={!expanded}>{render(rest,lead)}</div>
    <button type="button" className="institutional-text__more" aria-expanded={expanded} aria-controls={restId}
      onClick={()=>setExpanded(value=>!value)}>{expanded?'Ver menos':'Ver más'}<ChevronRight size={16} aria-hidden="true"
      style={{transform:expanded?'rotate(-90deg)':'rotate(90deg)'}}/></button>
  </>;
}

function renderBlock(block:TextBlock,index:number) {
  {
    if(block.kind==='paragraph')return <p key={index}>{linkInstitutionalContacts(block.text)}</p>;
    const items=block.items.map((item,itemIndex)=><li key={itemIndex}
      {...('number' in item?{value:item.number}:{})} className="whitespace-pre-line break-words">{linkInstitutionalContacts(item.text)}</li>);
    return block.kind==='ordered'
      ?<ol key={index} start={block.items[0].number} className="mb-[15px] list-decimal space-y-2 pl-6">{items}</ol>
      :<ul key={index} className="mb-[15px] list-disc space-y-2 pl-6">{items}</ul>;
  }
}

/**
 * Acronyms of an answer with the meaning the organization published. The
 * label comes from the backend; without it, or without acronyms, nothing renders.
 */
export function InstitutionalAcronyms({items,label}:{items:KnowledgeAcronym[];label?:string|null}) {
  const title=label?.trim();
  if(!items.length||!title)return null;
  return <div className="institutional-acronyms" role="group" aria-label={title} data-testid="institutional-acronyms">
    <p className="institutional-acronyms__label" aria-hidden="true">{title}</p>
    <dl>{items.map(item=><div key={item.acronym}><dt><abbr title={item.expansion}>{item.acronym}</abbr></dt><dd>{item.expansion}</dd></div>)}</dl>
  </div>;
}

export const MAX_INSTITUTIONAL_WHATSAPP_CHARS=3500;
export const DEFAULT_WHATSAPP_SHARE_LABEL='Enviar por WhatsApp';
export const DEFAULT_PRINT_ANSWER_LABEL='Imprimir o guardar en PDF';
export const DEFAULT_PRINT_DISCLAIMER='Información orientativa. Confirmá los requisitos con el organismo';

const nonEmptyUi=(ui:Record<string,string|undefined>|null|undefined,keys:readonly string[]):string|null=>{
  if(!ui)return null;
  for(const key of keys){
    const value=ui[key];
    if(typeof value==='string'&&value.trim().length>0)return value.trim();
  }
  return null;
};

export function resolveInstitutionalShareLabels(labels?:object|null) {
  const ui=labels as Record<string,string|undefined>|null|undefined;
  return {
    whatsapp:nonEmptyUi(ui,['share_whatsapp','whatsapp_share','send_whatsapp'])??DEFAULT_WHATSAPP_SHARE_LABEL,
    print:nonEmptyUi(ui,['print_answer','print','print_or_pdf'])??DEFAULT_PRINT_ANSWER_LABEL,
    disclaimer:nonEmptyUi(ui,['print_disclaimer','orientative_notice','disclaimer'])??DEFAULT_PRINT_DISCLAIMER,
  };
}

/** Convert response text to clean plain text without Markdown syntax. */
export function stripMarkdownToPlainText(text:string):string {
  return text
    .replace(/\r\n?/g,'\n')
    .replace(/```[^\n]*\n([\s\S]*?)```/g,'$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g,'$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,(_,label:string,url:string)=>
      label.trim()===url.trim()?url.trim():`${label.trim()} (${url.trim()})`)
    .replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
    .replace(/`([^`]+)`/g,'$1')
    .replace(/^[ \t]*#{1,6}[ \t]+/gm,'')
    .replace(/^[ \t]*>[ \t]?/gm,'')
    .replace(/^[ \t]*(?:[-*_][ \t]*){3,}$/gm,'')
    .replace(/\*\*([^*]+)\*\*/g,'$1')
    .replace(/(^|[\s([{"'¡¿])__([^_]+)__(?=$|[\s.,;:!?)\]}"'])/g,'$1$2')
    .replace(/(^|[\s([{"'¡¿])\*([^*\n]+)\*(?=$|[\s.,;:!?)\]}"'])/g,'$1$2')
    .replace(/(^|[\s([{"'¡¿])_([^_\n]+)_(?=$|[\s.,;:!?)\]}"'])/g,'$1$2')
    .replace(/~~([^~]+)~~/g,'$1')
    .replace(/^[ \t]*[-*][ \t]+/gm,'• ')
    .replace(/[ \t]+\n/g,'\n')
    .replace(/\n{3,}/g,'\n\n')
    .trim();
}

const VALID_NODE_ID=/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/;
const PLATFORM_HOST=/(?:^|\.)(?:chatboc\.ar|vercel\.app|localhost|127\.0\.0\.1)$/i;

/** Build the public portal link for a tenant answer (with node query when available). */
export function buildInstitutionalPortalUrl(tenantSlug:string,nodeId?:string|null,currentHref?:string):string {
  const slug=tenantSlug.trim();
  const href=currentHref??(typeof window!=='undefined'?window.location.href:'');
  let origin='https://www.chatboc.ar';
  let basePath=slug?`/t/${encodeURIComponent(slug)}`:'/';
  try {
    if(href){
      const parsed=new URL(href);
      if(parsed.protocol==='http:'||parsed.protocol==='https:'){
        origin=parsed.origin;
        const normalizedPath=parsed.pathname.replace(/\/+$/,'')||'/';
        const tenantPath=slug?`/t/${encodeURIComponent(slug)}`:'';
        if(tenantPath&&normalizedPath.toLowerCase()===tenantPath.toLowerCase()){
          basePath=normalizedPath;
        }else if(normalizedPath==='/'&&!PLATFORM_HOST.test(parsed.hostname)){
          basePath='/';
        }
      }
    }
  }catch{
    // Keep canonical fallback URL when current location cannot be parsed.
  }
  const url=new URL(basePath,origin);
  const cleanNode=typeof nodeId==='string'?nodeId.trim():'';
  if(cleanNode&&VALID_NODE_ID.test(cleanNode))url.searchParams.set('tema',cleanNode);
  return url.href;
}

export interface InstitutionalWhatsAppShareInput {
  title:string;
  text:string;
  acronyms?:KnowledgeAcronym[];
  acronymsLabel?:string|null;
  links?:Array<{label:string;url:string}>;
  portalUrl?:string|null;
  maxLength?:number;
}

const sliceWithoutBrokenSurrogate=(value:string,length:number):string=>{
  if(length<=0)return '';
  let sliced=value.slice(0,length);
  const last=sliced.charCodeAt(sliced.length-1);
  if(last>=0xd800&&last<=0xdbff)sliced=sliced.slice(0,-1);
  return sliced;
};

/** Compose plain-text WhatsApp message, truncating body with «…» while preserving portal URL. */
export function buildInstitutionalWhatsAppText(input:InstitutionalWhatsAppShareInput):string {
  const maxLength=Math.max(1,input.maxLength??MAX_INSTITUTIONAL_WHATSAPP_CHARS);
  const parts:string[]=[];
  const title=stripMarkdownToPlainText(input.title);
  if(title)parts.push(title);
  const bodyText=stripMarkdownToPlainText(input.text);
  if(bodyText)parts.push(bodyText);
  const acronyms=(input.acronyms??[]).filter(item=>item.acronym.trim()&&item.expansion.trim());
  if(acronyms.length){
    const label=input.acronymsLabel?.trim()||'Siglas';
    parts.push(`${label}:\n${acronyms.map(item=>`• ${item.acronym.trim()}: ${item.expansion.trim()}`).join('\n')}`);
  }
  const links=(input.links??[]).filter(link=>link.label.trim()&&link.url.trim());
  if(links.length){
    parts.push(`Enlaces de referencia:\n${links.map(link=>`• ${stripMarkdownToPlainText(link.label)}: ${link.url.trim()}`).join('\n')}`);
  }
  const body=parts.join('\n\n');
  const portalUrl=input.portalUrl?.trim()||'';
  const footer=portalUrl?`Ver en el portal: ${portalUrl}`:'';
  const combined=footer?(body?`${body}\n\n${footer}`:footer):body;
  if(combined.length<=maxLength)return combined;
  if(!footer){
    return `${sliceWithoutBrokenSurrogate(body,maxLength-1).trimEnd()}…`;
  }
  const suffix=`\n\n${footer}`;
  const available=maxLength-suffix.length-1;
  if(available<=0)return footer;
  const truncated=sliceWithoutBrokenSurrogate(body,available).trimEnd();
  return `${truncated}…${suffix}`;
}

export function buildInstitutionalWhatsAppUrl(input:InstitutionalWhatsAppShareInput):string {
  return `https://wa.me/?text=${encodeURIComponent(buildInstitutionalWhatsAppText(input))}`;
}

export function openInstitutionalWhatsAppShare(url:string):void {
  if(typeof window==='undefined'||!url.startsWith('https://wa.me/?text='))return;
  const opened=window.open(url,'_blank','noopener,noreferrer');
  if(opened)opened.opener=null;
}

export function formatInstitutionalPrintDate(date=new Date()):string {
  try {
    return new Intl.DateTimeFormat('es-AR',{dateStyle:'long',timeStyle:'short'}).format(date);
  }catch{
    return date.toLocaleString('es-AR');
  }
}

export const DEFAULT_OTHER_WAYS_LABEL='Otras formas de seguir';
export const DEFAULT_REWRITE_QUESTION_LABEL='Escribir la consulta de otra forma';

export function resolveInstitutionalNoAnswerLabels(labels?:object|null) {
  const ui=labels as Record<string,string|undefined>|null|undefined;
  return {
    otherWays:nonEmptyUi(ui,['other_ways','other_ways_to_continue','no_answer_other_ways','fallback_heading'])??DEFAULT_OTHER_WAYS_LABEL,
    rewriteQuestion:nonEmptyUi(ui,['rewrite_question','rephrase_question','write_another_way','no_answer_rewrite'])??DEFAULT_REWRITE_QUESTION_LABEL,
  };
}

export type InstitutionalActionItem=KnowledgeNode['actions'][number];
export interface InstitutionalFallbackAction {
  action:InstitutionalActionItem;
  isContact:boolean;
}

const normalizeActionText=(value:string):string=>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();

const CONTACT_TARGET_RE=/(?:^|[^a-z0-9])(contactos?|contacts?|atencion[_-]?humana|humano|humana|hablar|operadora?|asesora?|atencion[_-]?personal(?:izada)?|canales?[_-]?de[_-]?atencion)(?:$|[^a-z0-9])/;
const CONTACT_LABEL_RE=/(?:\bcontactos?\b|\bcontactar(?:se|nos)?\b|\bhablar\s+con\b|\bcomunicarse\s+con\b|\bcomunicate\b|\batencion\s+(?:humana|personal|personalizada|al\s+publico|ciudadana|telefonica|presencial)\b|\bcanales?\s+de\s+(?:atencion|contacto)\b|\b(?:con\s+)?una\s+persona\b|\b(?:un|una)\s+(?:operadora?|asesora?|representante)\b)/;

/** Detect a published human-contact or attention option without hardcoding org IDs. */
export function isInstitutionalContactAction(action:InstitutionalActionItem):boolean {
  if(CONTACT_TARGET_RE.test(normalizeActionText(action.target)))return true;
  return CONTACT_LABEL_RE.test(normalizeActionText(action.label));
}

/** Deduplicate published start-menu actions and place contact/human access first. */
export function orderInstitutionalFallbackActions(actions:readonly InstitutionalActionItem[]):InstitutionalFallbackAction[] {
  const deduped=actions.filter((action,index,list)=>
    list.findIndex(other=>other.target===action.target&&other.label===action.label)===index,
  );
  const contacts:InstitutionalFallbackAction[]=[];
  const others:InstitutionalFallbackAction[]=[];
  for(const action of deduped){
    if(isInstitutionalContactAction(action))contacts.push({action,isContact:true});
    else others.push({action,isContact:false});
  }
  return [...contacts,...others];
}

export interface InstitutionalNoAnswerFallbackProps {
  actions:readonly InstitutionalActionItem[];
  labels:{otherWays:string;rewriteQuestion:string};
  formatChoiceLabel:(label:string)=>{emoji:string|null;words:string};
  onSelectAction:(action:InstitutionalActionItem,origin:HTMLButtonElement)=>void;
  onRewriteQuestion:()=>void;
  disabled?:boolean;
  announcePolite?:boolean;
  showChevron?:boolean;
}

export function InstitutionalNoAnswerFallback({
  actions,
  labels,
  formatChoiceLabel,
  onSelectAction,
  onRewriteQuestion,
  disabled=false,
  announcePolite=true,
  showChevron=false,
}:InstitutionalNoAnswerFallbackProps) {
  const headingId=useId();
  const ordered=orderInstitutionalFallbackActions(actions);
  return <section
    className="institutional-no-answer"
    aria-labelledby={headingId}
    aria-live={announcePolite?'polite':undefined}
    aria-atomic={announcePolite?'true':undefined}
    data-testid="institutional-no-answer"
  >
    <H3 id={headingId} className="institutional-no-answer__heading">{labels.otherWays}</H3>
    {ordered.length>0?<div className="institutional-no-answer__actions" data-no-answer-actions>
      {ordered.map(({action,isContact})=>{
        const label=formatChoiceLabel(action.label);
        return <button
          key={`${action.target}:${action.label}`}
          type="button"
          disabled={disabled}
          data-institutional-choice=""
          data-contact-action={isContact?'true':undefined}
          className={isContact?'institutional-no-answer__button institutional-no-answer__button--contact':'institutional-no-answer__button'}
          onClick={event=>onSelectAction(action,event.currentTarget)}
        >
          <span className="institutional-no-answer__button-content">
            {isContact?<Phone size={17} aria-hidden="true" className="institutional-no-answer__button-icon"/>:null}
            <span className="institutional-no-answer__button-code">{action.code}</span>
            {' '}{label.emoji?<><span aria-hidden="true" className="shrink-0">{label.emoji}</span>{' '}</>:null}<span>{label.words}</span>
          </span>
          {showChevron?<ChevronRight size={16} aria-hidden="true"/>:null}
        </button>;
      })}
    </div>:null}
    <div className="institutional-no-answer__rewrite">
      <button
        type="button"
        disabled={disabled}
        data-action="rewrite-question"
        className="institutional-no-answer__rewrite-button"
        onClick={onRewriteQuestion}
      >
        <PenLine size={17} aria-hidden="true"/>
        <span>{labels.rewriteQuestion}</span>
      </button>
    </div>
  </section>;
}
