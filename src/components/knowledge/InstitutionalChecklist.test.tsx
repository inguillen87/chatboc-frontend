import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import InstitutionalChecklist,{checklistKey,checklistMessage,readChecklist} from './InstitutionalChecklist';
import {knowledgeChecklist} from './institutionalAssistantContract';

const items=['DNI.','Certificado médico.','Planilla firmada.'];
const labels={checklist_open:'Armar mi lista para llevar',checklist_close:'Cerrar la lista',checklist_title:'Mi lista para llevar',checklist_progress:'Tenés {done} de {total}.',
  checklist_done:'Ya tenés todo.',checklist_clear:'Desmarcar todo',checklist_share:'Enviarme la lista por WhatsApp',checklist_have:'Ya lo tengo',checklist_missing:'Me falta'};
const props={tenant:'demo',revision:'a'.repeat(64),nodeId:'requisitos',title:'Requisitos',items,labels,pageUrl:'https://demo.example/?tema=requisitos'};

describe('the list of documents to bring',()=>{
  beforeEach(()=>window.localStorage.clear());
  afterEach(()=>{cleanup();vi.restoreAllMocks();});

  it('opens on request, counts what is ready and remembers it on this device only',()=>{
    const first=render(<InstitutionalChecklist {...props}/>);
    const toggle=screen.getByRole('button',{name:'Armar mi lista para llevar'});
    expect(toggle).toHaveAttribute('aria-expanded','false');
    fireEvent.click(toggle);
    expect(screen.getByRole('status')).toHaveTextContent('Tenés 0 de 3.');
    fireEvent.click(screen.getByRole('checkbox',{name:'DNI.'}));
    fireEvent.click(screen.getByRole('checkbox',{name:'Planilla firmada.'}));
    expect(screen.getByRole('status')).toHaveTextContent('Tenés 2 de 3.');
    expect(readChecklist(checklistKey('demo','a'.repeat(64),'requisitos'),3)).toEqual([true,false,true]);
    first.unmount();
    // Coming back: the list is open and as it was left.
    render(<InstitutionalChecklist {...props}/>);
    expect(screen.getByRole('checkbox',{name:'DNI.'})).toBeChecked();
    expect(screen.getByRole('checkbox',{name:'Certificado médico.'})).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox',{name:'Certificado médico.'}));
    expect(screen.getByRole('status')).toHaveTextContent('Ya tenés todo.');
    fireEvent.click(screen.getByRole('button',{name:'Desmarcar todo'}));
    expect(screen.getByRole('status')).toHaveTextContent('Tenés 0 de 3.');
    expect(window.localStorage.getItem(checklistKey('demo','a'.repeat(64),'requisitos'))).toBeNull();
  });

  it('starts clean when the answer was corrected or the list changed',()=>{
    window.localStorage.setItem(checklistKey('demo','a'.repeat(64),'requisitos'),JSON.stringify({done:[true,true,false],at:Date.now()}));
    expect(readChecklist(checklistKey('demo','b'.repeat(64),'requisitos'),3)).toEqual([false,false,false]);
    expect(readChecklist(checklistKey('demo','a'.repeat(64),'requisitos'),4)).toEqual([false,false,false,false]);
    window.localStorage.setItem('viejo',JSON.stringify({done:[true],at:Date.now()-200*86400000}));
    expect(readChecklist('viejo',1)).toEqual([false]);
    window.localStorage.setItem('roto','{');
    expect(readChecklist('roto',2)).toEqual([false,false]);
  });

  it('sends the list to oneself by WhatsApp, what is missing first',()=>{
    const opened=vi.spyOn(window,'open').mockReturnValue(null);
    render(<InstitutionalChecklist {...props}/>);
    fireEvent.click(screen.getByRole('button',{name:'Armar mi lista para llevar'}));
    fireEvent.click(screen.getByRole('checkbox',{name:'DNI.'}));
    fireEvent.click(screen.getByRole('button',{name:'Enviarme la lista por WhatsApp'}));
    const url=String(opened.mock.calls[0][0]);
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1])).toBe('*Requisitos*\n\n*Me falta*\n☐ Certificado médico.\n☐ Planilla firmada.\n\n*Ya lo tengo*\n☑ DNI.\n\nhttps://demo.example/?tema=requisitos');
    expect(checklistMessage('T',['a','b','c'],[true,true,true],labels,'u')).toBe('*T*\n\n*Ya lo tengo*\n☑ a\n☑ b\n☑ c\n\nu');
  });

  it('uses only a well-formed list from the server',()=>{
    expect(knowledgeChecklist({checklist:items})).toEqual(items);
    for(const bad of [undefined,'DNI',['a','b'],['a','b',3],['a','','c'],Array.from({length:21},()=>'x'),['a','b','x'.repeat(401)]])
      expect(knowledgeChecklist({checklist:bad})).toEqual([]);
  });
});
