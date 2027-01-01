import React,{useId,useRef,useState} from 'react';
import {ArrowRight,MapPin,MessageSquareText,MousePointerClick,Navigation,ShieldCheck} from 'lucide-react';
import type {KnowledgeLocality} from './InstitutionalLocality';

import {H4} from './niveles';
/** Argentine side of Isla Grande de Tierra del Fuego, as [lng,lat]: a schematic outline, not a survey. */
const TDF_OUTLINE:Array<[number,number]>=[
  [-68.61,-52.65],[-68.25,-53.0],[-68.5,-53.15],[-68.2,-53.32],[-67.95,-53.6],[-67.7,-53.8],[-67.3,-54.0],
  [-66.75,-54.25],[-66.3,-54.48],[-65.7,-54.65],[-65.15,-54.66],[-65.3,-54.92],[-66.0,-55.02],[-66.6,-55.03],
  [-67.3,-54.93],[-68.0,-54.87],[-68.61,-54.89],
];
const TDF_LAKE:Array<[number,number]>=[[-68.61,-54.53],[-67.9,-54.5],[-67.25,-54.55],[-67.9,-54.6],[-68.61,-54.6]];
const insideTdf=(place:KnowledgeLocality)=>typeof place.lat==='number'&&typeof place.lng==='number'
  &&place.lat<-52.5&&place.lat>-55.2&&place.lng>-68.7&&place.lng<-65;

const WIDTH=520,HEIGHT=330,PAD=34;

/** Directions to a place in the person's own maps app; coordinates only, nothing about them. */
const directions=(place:KnowledgeLocality)=>typeof place.lat==='number'&&typeof place.lng==='number'
  ?`https://www.google.com/maps/dir/?api=1&destination=${place.lat.toFixed(5)},${place.lng.toFixed(5)}`:null;

/**
 * Where the offices are, as a live picture and as plain controls. Pointing at a city (on the
 * map or in the list) lights up both; a click on a pin opens that city's contacts, and each
 * city has «Cómo llegar». The picture stays out of the accessibility tree: every action it
 * offers is also a button or a link beside it, so nothing depends on seeing or on a mouse.
 */
export function InstitutionalPlacesMap({localities,value,disabled,onOpen}:{
  localities:KnowledgeLocality[];value:string|null;disabled?:boolean;
  onOpen:(place:KnowledgeLocality,origin:HTMLElement)=>void;
}) {
  const headingId=useId();
  const [active,setActive]=useState<string|null>(null);
  const buttons=useRef(new Map<string,HTMLButtonElement>());
  const located=localities.filter(place=>typeof place.lat==='number'&&typeof place.lng==='number');
  if(localities.length<2)return null;
  const outline=located.length===localities.length&&located.every(insideTdf);
  const points:Array<[number,number]>=[...located.map(place=>[place.lng!,place.lat!] as [number,number]),...(outline?TDF_OUTLINE:[])];
  const lngs=points.map(point=>point[0]),lats=points.map(point=>point[1]);
  const minLng=Math.min(...lngs),maxLng=Math.max(...lngs),minLat=Math.min(...lats),maxLat=Math.max(...lats);
  const squeeze=Math.cos(((minLat+maxLat)/2)*Math.PI/180);
  const spanX=Math.max((maxLng-minLng)*squeeze,.01),spanY=Math.max(maxLat-minLat,.01);
  const scale=Math.min((WIDTH-PAD*2)/spanX,(HEIGHT-PAD*2)/spanY);
  const offsetX=(WIDTH-spanX*scale)/2,offsetY=(HEIGHT-spanY*scale)/2;
  const project=([lng,lat]:[number,number])=>[offsetX+(lng-minLng)*squeeze*scale,offsetY+(maxLat-lat)*scale] as const;
  const path=(shape:Array<[number,number]>)=>shape.map((point,index)=>`${index?'L':'M'}${project(point).map(n=>n.toFixed(1)).join(' ')}`).join(' ')+' Z';
  // The road that joins the cities, north to south: a line through them, not a surveyed route.
  const road=[...located].sort((first,second)=>second.lat!-first.lat!).map((place,index)=>`${index?'L':'M'}${project([place.lng!,place.lat!]).map(n=>n.toFixed(1)).join(' ')}`).join(' ');
  const lit=active??value;
  const open=(place:KnowledgeLocality)=>{const origin=buttons.current.get(place.label);if(origin&&!disabled)onOpen(place,origin);};
  return <section className="institutional-places" aria-labelledby={headingId} data-a11y-secondary="">
    <div className="institutional-places__copy">
      <H4 id={headingId}>Oficinas por ciudad</H4>
      <p>Elegí tu ciudad para ver direcciones, teléfonos y horarios de atención.</p>
      <ul>
        {localities.map(place=><li key={place.label} data-lit={lit===place.label||undefined}
          onMouseEnter={()=>setActive(place.label)} onMouseLeave={()=>setActive(null)}
          onFocus={()=>setActive(place.label)} onBlur={()=>setActive(null)}>
          <button type="button" disabled={disabled} aria-current={value===place.label?'true':undefined}
            ref={element=>{if(element)buttons.current.set(place.label,element);else buttons.current.delete(place.label);}}
            onClick={event=>onOpen(place,event.currentTarget)}>
            <MapPin size={20} aria-hidden="true"/><span>Contactos de {place.label}</span><ArrowRight size={18} aria-hidden="true"/>
          </button>
          {directions(place)?<a className="institutional-places__route" href={directions(place)!} target="_blank" rel="noopener noreferrer"
            aria-label={`Cómo llegar a ${place.label} (abre Google Maps en otra pestaña)`}>
            <Navigation size={18} aria-hidden="true"/><span>Cómo llegar</span>
          </a>:null}
        </li>)}
      </ul>
      <p className="institutional-places__note">El mapa muestra {localities.length} ciudades. Tocá una ciudad en el mapa o usá los botones: hacen lo mismo.</p>
    </div>
    {located.length>=2?<svg className="institutional-places__map" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true" focusable="false">
      {outline?<path className="institutional-places__land" d={path(TDF_OUTLINE)}/>:null}
      {outline?<path className="institutional-places__lake" d={path(TDF_LAKE)}/>:null}
      <path className="institutional-places__road" d={road}/>
      {located.map((place,index)=>{
        const [x,y]=project([place.lng!,place.lat!]);
        const left=x>WIDTH*.62;
        return <g key={place.label} className="institutional-places__pin" data-lit={lit===place.label||undefined}
          data-current={value===place.label||undefined} style={{'--pin-delay':`${index*.18}s`} as React.CSSProperties}
          onMouseEnter={()=>setActive(place.label)} onMouseLeave={()=>setActive(null)} onClick={()=>open(place)}>
          <circle cx={x} cy={y} r={30} className="institutional-places__hit"/>
          <circle cx={x} cy={y} r={13} className="institutional-places__pulse"/>
          <circle cx={x} cy={y} r={13} className="institutional-places__halo"/>
          <circle cx={x} cy={y} r={7} className="institutional-places__dot"/>
          <text x={x+(left?-20:20)} y={y+6} textAnchor={left?'end':'start'}>{place.label}</text>
          {value===place.label?<text className="institutional-places__here" x={x+(left?-20:20)} y={y+26} textAnchor={left?'end':'start'}>Tu ciudad</text>:null}
        </g>;
      })}
    </svg>:null}
  </section>;
}

const STEPS=[
  {icon:MessageSquareText,title:'Preguntá o elegí un tema',text:'Escribí con tus palabras, dictá con el micrófono o tocá uno de los temas.'},
  {icon:MousePointerClick,title:'Leé o escuchá la respuesta',text:'Cada respuesta es corta, se puede escuchar y tiene una versión en lectura fácil.'},
  {icon:ShieldCheck,title:'Revisá la fuente y seguí',text:'Abajo de cada respuesta están sus fuentes y el contacto de tu ciudad.'},
];

/** Three steps in order — a real sequence, so they are an ordered list and carry numbers. */
export function InstitutionalHowItWorks() {
  const headingId=useId();
  return <section className="institutional-steps" aria-labelledby={headingId} data-a11y-secondary="">
    <H4 id={headingId}>Cómo funciona</H4>
    <ol>
      {STEPS.map(({icon:Icon,title,text},index)=><li key={title}>
        <span className="institutional-steps__number" aria-hidden="true">{String(index+1).padStart(2,'0')}</span>
        <Icon size={26} aria-hidden="true"/>
        <p className="institutional-steps__title">{title}</p>
        <p>{text}</p>
      </li>)}
    </ol>
    <p className="institutional-steps__note">No hace falta registrarse ni dar datos personales.</p>
  </section>;
}

/**
 * Topic as a filter of the quick search: one list instead of tabbing through every card.
 * Choosing does nothing by itself; «Ver tema» opens it (WCAG 3.2.2, no change on input).
 */
export function InstitutionalTopicPicker({topics,disabled,onOpen}:{
  topics:Array<{id:string;label:string}>;disabled?:boolean;onOpen:(id:string,origin:HTMLElement)=>void;
}) {
  const selectId=useId();
  const [topic,setTopic]=useState('');
  if(topics.length<2)return null;
  return <form className="institutional-topic-picker" onSubmit={event=>{
    event.preventDefault();
    const origin=(event.nativeEvent as SubmitEvent).submitter;
    if(topic)onOpen(topic,origin instanceof HTMLElement?origin:event.currentTarget);
  }}>
    <label htmlFor={selectId}>O elegí un tema</label>
    <div>
      <select id={selectId} value={topic} disabled={disabled} onChange={event=>setTopic(event.target.value)}>
        <option value="">Todos los temas</option>
        {topics.map(item=><option key={item.id} value={item.id}>{item.label.replace(/^[^\p{L}\p{N}¿¡]+/u,'').trim()||item.label}</option>)}
      </select>
      <button type="submit" disabled={disabled||!topic}>Ver tema<ArrowRight size={18} aria-hidden="true"/></button>
    </div>
  </form>;
}
