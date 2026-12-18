import React from 'react';
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {workspace,source} from '../../../tests/fixtures/institutional-assistant.synthetic';
import type {KnowledgeSource} from './institutionalAssistantContract';
vi.mock('@/utils/api',()=>({apiFetch:vi.fn()}));
import {KnowledgeSourceDialog} from './InstitutionalAssistantDialogs';

afterEach(cleanup);

const make=(id:string,title:string,extra:Partial<KnowledgeSource>={}):KnowledgeSource=>({...source,id,title,sha256:id.padEnd(64,'0').slice(0,64),...extra});

describe('«Documentos y fuentes» for the public (screen-reader review, TDF)',()=>{
  const sources=[
    make('plan','Plan de implementación (proyecto)',{source_authority:'project'}),
    make('notes','Mensajes recibidos',{source_authority:'user_supplied_note'}),
    make('law','Ley provincial',{source_authority:'official_norm'}),
    make('guide','Guía de requisitos',{source_authority:'operational_document',review_status:'reviewed'}),
  ];
  const model=()=>{const value=workspace({visibility:'public',can_edit:false});value.knowledge!.sources=sources;return value;};

  it('shows short groups with headings and leaves internal working material out',()=>{
    render(<KnowledgeSourceDialog workspace={model()} open mode="public" onOpenChange={()=>{}} restoreFocus={()=>{}}/>);
    expect(screen.getByRole('heading',{level:3,name:'Normas'})).toBeInTheDocument();
    expect(screen.getByRole('heading',{level:3,name:'Información de referencia'})).toBeInTheDocument();
    expect(within(screen.getByRole('region',{name:'Normas'})).getByRole('heading',{level:4,name:'Ley provincial'})).toBeInTheDocument();
    expect(screen.queryByText('Plan de implementación (proyecto)')).not.toBeInTheDocument();
    expect(screen.queryByText('Mensajes recibidos')).not.toBeInTheDocument();
  });

  it('never shows internal working material to the public, even when pointed at',()=>{
    render(<KnowledgeSourceDialog workspace={model()} open mode="public" highlightedSourceId="plan" onOpenChange={()=>{}} restoreFocus={()=>{}}/>);
    expect(screen.queryByRole('heading',{name:'Plan de implementación (proyecto)'})).not.toBeInTheDocument();
    expect(screen.queryByRole('heading',{name:'Mensajes recibidos'})).not.toBeInTheDocument();
  });

  it('keeps the full list in the console',()=>{
    render(<KnowledgeSourceDialog workspace={model()} open onOpenChange={()=>{}} restoreFocus={()=>{}}/>);
    expect(screen.getByRole('heading',{level:3,name:'Plan de implementación (proyecto)'})).toBeInTheDocument();
    expect(screen.queryByRole('heading',{name:'Normas'})).not.toBeInTheDocument();
  });
});

describe('public sources: search and folded groups',()=>{
  const guide=(id:string,title:string)=>make(id,title,{source_authority:'operational_document',review_status:'reviewed'});
  const many=()=>{const value=workspace({visibility:'public',can_edit:false});
    value.knowledge!.sources=['RUPE mayores','RUPE menores','Requisitos CUD','Módulo Alimentario','Electrodependencia','Trabajo','Trámites'].map((title,index)=>guide(`s${index}`,title));return value;};

  it('filters by name without accents, counts the results and clears',()=>{
    render(<KnowledgeSourceDialog workspace={many()} open mode="public" onOpenChange={()=>{}} restoreFocus={()=>{}}/>);
    const box=screen.getByRole('searchbox',{name:'Buscar por nombre'});
    expect(screen.getByRole('status')).toHaveTextContent('7 documentos en 1 grupos');
    fireEvent.change(box,{target:{value:'modulo'}});
    expect(screen.getByRole('status')).toHaveTextContent('1 de 7 documentos');
    expect(screen.getByRole('heading',{level:4,name:'Módulo Alimentario'})).toBeInTheDocument();
    expect(screen.queryByRole('heading',{level:4,name:'RUPE mayores'})).not.toBeInTheDocument();
    fireEvent.change(box,{target:{value:'zzz'}});
    expect(screen.getByRole('status')).toHaveTextContent('Ningún documento coincide');
    fireEvent.click(screen.getByRole('button',{name:'Limpiar'}));
    expect(screen.getByRole('heading',{level:4,name:'RUPE mayores'})).toBeInTheDocument();
  });
});
