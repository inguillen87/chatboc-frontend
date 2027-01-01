import React from 'react';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {assistantUi,reply,workspace} from '../../../tests/fixtures/institutional-assistant.synthetic';
const transport=vi.hoisted(()=>({fetch:vi.fn()}));
vi.mock('@/utils/api',()=>({apiFetch:(...args:unknown[])=>transport.fetch(...args)}));
import InstitutionalAssistant from './InstitutionalAssistant';
import {boardColumns,boardCsv} from './InstitutionalAssistantBoard';
import {BOARD_UI_KEYS,parseQuestionMetrics} from './institutionalQuestionMetricsContract';

const base=['title','description','period','answered','uncovered','typed_navigation','sources','unavailable','uncovered_rate','uncovered_by_node','answered_by_node',
  'node','count','retired_node','empty','privacy','truncated','resolution_rate','resolution_detail','feedback_title','feedback_description','feedback_helpful',
  'feedback_unhelpful','feedback_rate','feedback_by_node','feedback_empty'];
const copy:Record<string,string>={...Object.fromEntries([...base,...BOARD_UI_KEYS].map(key=>[key,`rótulo ${key}`])),
  period_option:'{days} días',improve_uncovered:'sin respuesta {count}',improve_unhelpful:'no sirvió {count}'};
const admin=()=>workspace({ui:{...assistantUi,question_metrics:'Tablero'}});
const days=(length:number)=>Array.from({length},(_,index)=>({date:new Date(Date.UTC(2026,10,1+index)).toISOString().slice(0,10),count:index===length-1?5:1}));
const metrics=(overrides:Record<string,unknown>={})=>({contract_version:'chatboc.institutional_assistant_metrics.v1',tenant:{id:701,slug:'qa-knowledge'},days:30,truncated:false,
  totals:{answered:3,uncovered:1,typed_navigation:0,sources:0,unavailable:0},uncovered_rate:.25,resolution_rate:.75,interpreted:4,
  uncovered_by_node:[],answered_by_node:[],feedback:{helpful:1,unhelpful:1,helpful_rate:.5,unhelpful_by_node:[]},
  activity:{total:34,visits:30,questions:4,by_channel:{web_reader:20,whatsapp:14},by_day:days(30),by_node:[{node_id:'requirements',count:30,title:'=Requisitos',is_start:false}]},
  improve:[{node_id:'requirements',title:'Requisitos',is_start:false,uncovered:1,unhelpful:2},{node_id:'start',title:'Inicio',is_start:true,uncovered:1,unhelpful:0}],
  ui:copy,...overrides});
const show=(payload:unknown)=>{
  transport.fetch.mockImplementation(async(path:string)=>path.includes('/metrics')?payload:path.includes('/nodes/')?reply('requirements',admin()):admin());
  render(<InstitutionalAssistant showBoard tenantSlug="qa-knowledge" sessionKey="actor-a"/>);
};
beforeEach(()=>{transport.fetch.mockReset();});
afterEach(cleanup);

describe('board of consultations',()=>{
  it('is open from the start and says what to improve, with a way to fix it',async()=>{
    show(metrics());
    const improve=within(await screen.findByRole('region',{name:copy.improve}));
    expect(screen.getByRole('tab',{name:'Tablero'})).toHaveAttribute('aria-selected','true');
    expect(improve.getByText('no sirvió 2')).toBeInTheDocument();expect(improve.getByText(copy.improve_start)).toBeInTheDocument();
    // Questions that matched no topic have no page to open.
    expect(improve.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(improve.getByRole('button',{name:`${copy.improve_open}: Requisitos`}));
    await waitFor(()=>expect(transport.fetch.mock.calls.some(([path])=>String(path).includes('/nodes/requirements'))).toBe(true));
    // Fixing it shows the answer, not the board it came from.
    expect(screen.getByRole('tab',{name:'Respuestas'})).toHaveAttribute('aria-selected','true');
    expect(screen.queryByRole('region',{name:copy.improve})).toBeNull();
  });
  it('shows one job at a time and keeps what was typed in another',async()=>{
    show(metrics());
    await screen.findByRole('region',{name:copy.improve});
    expect(screen.getAllByRole('tab').map(tab=>tab.textContent)).toEqual(['Tablero','Respuestas','Datos para vecinos','Revisión e informes','WhatsApp']);
    fireEvent.click(screen.getByRole('tab',{name:'Respuestas'}));
    const question=screen.getByRole('textbox',{name:assistantUi.question});
    fireEvent.change(question,{target:{value:'¿Dónde pido el certificado?'}});
    fireEvent.click(screen.getByRole('tab',{name:'WhatsApp'}));
    expect(screen.queryByRole('textbox',{name:assistantUi.question})).toBeNull();
    expect(screen.getByRole('region',{name:/Encontrá tu trámite/})).toBeVisible();
    fireEvent.click(screen.getByRole('tab',{name:'Respuestas'}));
    expect(screen.getByRole('textbox',{name:assistantUi.question})).toHaveValue('¿Dónde pido el certificado?');
  });
  it('names its chart in words and changes the period without hiding what is on screen',async()=>{
    show(metrics());
    expect(await screen.findByRole('img',{name:new RegExp(`${copy.by_day}.*34.*: 5`)})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'90 días'}));
    expect(screen.getByRole('region',{name:copy.improve})).toBeInTheDocument();
    expect(screen.getByRole('button',{name:'90 días'})).toHaveAttribute('aria-pressed','true');
    await waitFor(()=>expect(transport.fetch.mock.calls.some(([path])=>String(path).includes('metrics?days=90'))).toBe(true));
  });
  it('invents nothing when there was no activity',async()=>{
    show(metrics({totals:{answered:0,uncovered:0,typed_navigation:0,sources:0,unavailable:0},resolution_rate:null,uncovered_rate:null,interpreted:0,
      feedback:{helpful:0,unhelpful:0,helpful_rate:null,unhelpful_by_node:[]},improve:[],
      activity:{total:0,visits:0,questions:0,by_channel:{web_reader:0,whatsapp:0},by_day:days(30).map(item=>({...item,count:0})),by_node:[]}}));
    expect(await screen.findByText(copy.activity_empty)).toBeInTheDocument();
    expect(screen.getByText(copy.improve_empty)).toBeInTheDocument();
    expect(screen.queryByRole('img',{name:/by_day/})).toBeNull();expect(screen.queryByText('0 %')).toBeNull();
  });
  it('groups long periods by week without losing a day',()=>{
    const columns=boardColumns(days(90));
    expect(columns).toHaveLength(13);expect(columns.reduce((sum,item)=>sum+item.count,0)).toBe(94);
    expect(columns[12].count).toBe(11);expect(boardColumns(days(30))).toHaveLength(30);
  });
  it('exports a table Excel opens, where a title is never a formula',()=>{
    const csv=boardCsv(parseQuestionMetrics(metrics(),admin()));
    expect(csv.startsWith('\ufeff')).toBe(true);expect(csv).toContain(`"'=Requisitos";"30"`);
  });
  it('falls back to the previous panel when the new block is malformed',()=>{
    expect(parseQuestionMetrics(metrics({activity:{total:'34'}}),admin()).activity).toBeUndefined();
  });
});
