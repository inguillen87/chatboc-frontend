import React,{useState} from 'react';
import {CheckCircle2,Download,Globe,HelpCircle,MessageCircle,Printer,ThumbsDown} from 'lucide-react';
import {METRIC_PERIODS,type KnowledgeQuestionMetrics} from './institutionalQuestionMetricsContract';
import {InstitutionalTeamNotices} from './InstitutionalTeamNotices';

import {H3,H4} from './niveles';
const day=(iso:string)=>new Date(`${iso}T12:00:00`);
const short=(iso:string)=>day(iso).toLocaleDateString('es-AR',{day:'numeric',month:'short'});
const fill=(text:string,values:Record<string,string|number>)=>text.replace(/\{(\w+)\}/g,(whole,key)=>key in values?String(values[key]):whole);

/** Ninety daily columns do not fit on a phone: from two months on, each column is a week. */
export function boardColumns(days:{date:string;count:number}[]) {
  if(days.length<=31)return days;
  const weeks:{date:string;count:number}[]=[];
  // Whole weeks counted back from today, so the last column is comparable with the others.
  for(let end=days.length;end>0;end-=7){
    const week=days.slice(Math.max(0,end-7),end);
    weeks.unshift({date:week[0].date,count:week.reduce((sum,item)=>sum+item.count,0)});
  }
  return weeks;
}

/** Semicolons and a byte-order mark: the way Excel in Spanish opens a table without asking. */
export function boardCsv(data:KnowledgeQuestionMetrics) {
  const ui=data.ui,activity=data.activity!,improve=data.improve!;
  const cell=(value:string|number)=>{const text=String(value);return `"${(/^[=+\-@\t\r]/.test(text)?`'${text}`:text).replace(/"/g,'""')}"`;};
  const title=(row:{title:string|null})=>row.title??ui.retired_node;
  const rows:(string|number)[][]=[[ui.title,fill(ui.period,{days:data.days})],[ui.activity!,activity.total],
    [ui.channel_web_reader!,activity.by_channel.web_reader],[ui.channel_whatsapp!,activity.by_channel.whatsapp],
    [ui.answered,data.totals.answered],[ui.uncovered,data.totals.uncovered],
    [ui.feedback_helpful!,data.feedback!.helpful],[ui.feedback_unhelpful!,data.feedback!.unhelpful],[],
    [ui.day!,ui.count],...activity.by_day.map(item=>[item.date,item.count]),[],
    [ui.visited_by_node!,ui.count],...activity.by_node.map(row=>[title(row),row.count]),[],
    [ui.improve!,ui.uncovered,ui.feedback_unhelpful!],...improve.map(row=>[row.is_start?ui.improve_start!:title(row),row.uncovered,row.unhelpful])];
  return '\ufeff'+rows.map(row=>row.map(cell).join(';')).join('\r\n');
}

/** Enough to start the day; the rest is one press away. */
const FIRST_TO_FIX=3;

function printBoard() {
  const root=document.documentElement,done=()=>{root.classList.remove('printing-board');window.removeEventListener('afterprint',done);};
  root.classList.add('printing-board');window.addEventListener('afterprint',done);window.print();
}

/** What people look for and what to fix, for the institution's team. Counts only: no text and no person. */
export function InstitutionalAssistantBoard({data,days,canEdit,onDays,onOpenNode,children}:{data:KnowledgeQuestionMetrics;days:number;canEdit:boolean;
  onDays:(days:number)=>void;onOpenNode?:(nodeId:string,origin:HTMLElement)=>void;children:React.ReactNode}) {
  const [lit,setLit]=useState<number|null>(null),[all,setAll]=useState(false);
  const ui=data.ui,activity=data.activity!,improve=data.improve!,feedback=data.feedback!;
  const amount=(value:number)=>value.toLocaleString('es-AR');
  const percent=(value:number|null|undefined)=>typeof value==='number'?`${Math.round(value*100)} %`:'—';
  const columns=boardColumns(activity.by_day),weekly=activity.by_day.length>31;
  const top=Math.max(1,...columns.map(item=>item.count)),peak=columns.findIndex(item=>item.count===top);
  const named=(item:{date:string})=>weekly?fill(ui.week!,{date:short(item.date)}):short(item.date);
  const shown=lit??(peak>=0?peak:null);
  const chartTitle=weekly?ui.by_week!:ui.by_day!;
  const topics=activity.by_node.slice(0,6),most=Math.max(1,...topics.map(row=>row.count));
  const channels=[{key:'web_reader' as const,label:ui.channel_web_reader!,icon:Globe},{key:'whatsapp' as const,label:ui.channel_whatsapp!,icon:MessageCircle}];
  const download=()=>{
    const url=URL.createObjectURL(new Blob([boardCsv(data)],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download=`tablero-${data.tenant.slug}-${data.days}-dias.csv`;link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const interpreted=data.totals.answered+data.totals.uncovered,marks=feedback.helpful+feedback.unhelpful;
  // Labels that newer servers send and older ones do not: shown only when both the count and its label are there.
  const more=ui as Record<string,string|undefined>;
  const reasons=Object.entries(feedback.reasons??{}).filter((entry):entry is [string,number]=>Number.isSafeInteger(entry[1])&&entry[1]>0&&typeof more[`reason_${entry[0]}`]==='string');
  const notices=canEdit?<InstitutionalTeamNotices slug={data.tenant.slug}/>:null;
  // What to fix sits beside the numbers it comes from; on its own when there was no activity yet.
  const improveCard=<section aria-label={ui.improve} className="institutional-board__card institutional-board__improve"><H4>{ui.improve}</H4>
      {improve.length?<><p>{ui.improve_description}</p><ol>{(all?improve:improve.slice(0,FIRST_TO_FIX)).map(row=>{
        const name=row.is_start?ui.improve_start!:row.title??ui.retired_node;
        return <li key={row.node_id}><div><strong>{name}</strong><p>
          {row.uncovered?<span><HelpCircle size={16} aria-hidden="true"/>{fill(ui.improve_uncovered!,{count:row.uncovered})}</span>:null}
          {row.unhelpful?<span><ThumbsDown size={16} aria-hidden="true"/>{fill(ui.improve_unhelpful!,{count:row.unhelpful})}</span>:null}</p></div>
          {canEdit&&onOpenNode&&row.title&&!row.is_start?<button type="button" aria-label={`${ui.improve_open}: ${name}`} onClick={event=>onOpenNode(row.node_id,event.currentTarget)}>{ui.improve_open}</button>:null}</li>;
      })}</ol>{improve.length>FIRST_TO_FIX?<button type="button" className="institutional-board__more" aria-expanded={all} onClick={()=>setAll(value=>!value)}>{all?'Ver menos':`Ver los ${improve.length}`}</button>:null}</>:<p className="institutional-board__fine"><CheckCircle2 size={20} aria-hidden="true"/>{ui.improve_empty}</p>}
    </section>;
  return <div className="institutional-board">
    <header className="institutional-board__head"><div><H3>{ui.title}</H3><p>{ui.description}</p></div>
      <div className="institutional-board__tools">
        <div role="group" aria-label={ui.period_choice} className="institutional-board__periods">{METRIC_PERIODS.map(period=>
          <button type="button" key={period} aria-pressed={days===period} onClick={()=>onDays(period)}>{fill(ui.period_option!,{days:period})}</button>)}</div>
        <button type="button" onClick={download}><Download size={17} aria-hidden="true"/><span>{ui.download}</span></button>
        <button type="button" onClick={printBoard}><Printer size={17} aria-hidden="true"/><span>{ui.print}</span></button>
      </div></header>
    <dl className="institutional-board__tiles">
      <div data-lead="true"><dt>{ui.activity}</dt><dd>{amount(activity.total)}</dd>
        <dd>{activity.total?fill(ui.activity_detail!,{visits:amount(activity.visits),questions:amount(activity.questions)}):ui.activity_empty}</dd></div>
      <div><dt>{ui.resolution_rate??ui.answered}</dt><dd>{percent(data.resolution_rate)}</dd>
        <dd>{interpreted&&ui.resolution_detail?fill(ui.resolution_detail,{answered:data.totals.answered,interpreted}):ui.empty}</dd></div>
      <div><dt>{ui.feedback_rate}</dt><dd>{percent(feedback.helpful_rate)}</dd>
        <dd>{marks?`${ui.feedback_helpful}: ${feedback.helpful}. ${ui.feedback_unhelpful}: ${feedback.unhelpful}.`:ui.feedback_empty}</dd>
        {reasons.length&&more.feedback_reasons?<dd>{more.feedback_reasons}: {reasons.map(([key,total])=>`${more[`reason_${key}`]} ${amount(total)}`).join(' · ')}.</dd>:null}</div>
    </dl>
    {activity.total?<div className="institutional-board__grid">
      {improveCard}
      <div className="institutional-board__slides">
      <div className="institutional-board__stack">
        <section aria-label={chartTitle} className="institutional-board__card"><H4>{chartTitle}</H4>
          <p className="institutional-board__readout" aria-hidden="true">{shown!==null?<><strong>{amount(columns[shown].count)}</strong> {named(columns[shown])}</>:null}</p>
          <div role="img" aria-label={`${chartTitle}. ${ui.activity}: ${activity.total}. ${named(columns[peak])}: ${top}.`} className="institutional-board__columns" onMouseLeave={()=>setLit(null)}>
            {columns.map((item,index)=><span key={item.date} data-lit={shown===index?'true':undefined} title={`${named(item)}: ${item.count}`} onMouseEnter={()=>setLit(index)} onClick={()=>setLit(index)}>
              <i style={{height:item.count?`max(4px,${item.count/top*100}%)`:0}}/></span>)}
          </div>
          <p className="institutional-board__axis" aria-hidden="true"><span>{short(columns[0].date)}</span><span>{short(columns[columns.length-1].date)}</span></p>
        </section>
        <section aria-label={ui.channels} className="institutional-board__card"><H4>{ui.channels}</H4>
          <ul className="institutional-board__bars institutional-board__bars--pair">{channels.map(({key,label,icon:Icon})=><li key={key}><span><Icon size={18} aria-hidden="true"/>{label}</span><b>{amount(activity.by_channel[key])}</b>
            <i aria-hidden="true"><i style={{width:`${activity.by_channel[key]/activity.total*100}%`}}/></i></li>)}</ul></section>
      </div>
      {topics.length?<section aria-label={ui.visited_by_node} className="institutional-board__card"><H4>{ui.visited_by_node}</H4>
        <ul className="institutional-board__bars">{topics.map(row=>{
          const bar=<><span>{row.title??ui.retired_node}</span><b>{amount(row.count)}</b><i aria-hidden="true"><i style={{width:`${row.count/most*100}%`}}/></i></>;
          // The bar is also the way in: the team reads the answer people open the most.
          return canEdit&&onOpenNode&&row.title?<li key={row.node_id} data-opens="true"><button type="button" onClick={event=>onOpenNode(row.node_id,event.currentTarget)}>{bar}</button></li>:<li key={row.node_id}>{bar}</li>;
        })}</ul></section>:null}
      </div>
      {notices}
    </div>:null}
    {activity.total?null:improveCard}
    {activity.total?null:notices}
    <div className="institutional-board__foot">
    {activity.total||marks?<details className="institutional-board__details"><summary>{ui.details}</summary>
      <table><thead><tr><th scope="col">{weekly?ui.by_week:ui.day}</th><th scope="col">{ui.count}</th></tr></thead>
        <tbody>{columns.filter(item=>item.count).map(item=><tr key={item.date}><th scope="row">{named(item)}</th><td>{item.count}</td></tr>)}</tbody></table>
      {children}</details>:null}
    {data.truncated?<p className="institutional-assistant__metrics-note">{ui.truncated}</p>:null}
    <p className="institutional-assistant__metrics-note">{ui.privacy}</p>
    </div>
  </div>;
}
