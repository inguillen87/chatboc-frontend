import React from 'react';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {node,reply,workspace} from '../../../tests/fixtures/institutional-assistant.synthetic';
const mocks=vi.hoisted(()=>({fetch:vi.fn()}));
vi.mock('@/utils/api',()=>({apiFetch:(...args:unknown[])=>mocks.fetch(...args)}));
import InstitutionalAssistant from './InstitutionalAssistant';

const publicWorkspace=()=>{
  const value=workspace({visibility:'public',can_edit:false});
  value.knowledge!.initial.actions=[{code:'1',label:'Tema publicado 1',target:'topic-1'}];
  value.knowledge!.topics=[{id:'topic-1',label:'Tema publicado 1'}];
  return value;
};
const answer=()=>{const result=node('topic-1');result.actions=[{code:'0',label:'Volver al inicio',target:'start'}];return result;};
const view=(mode:'public'|'admin'='public')=><InstitutionalAssistant tenantSlug="qa-knowledge" mode={mode} sessionKey={mode==='admin'?'actor-a':undefined}/>;
const tema=()=>new URLSearchParams(window.location.search).get('tema');
beforeEach(()=>{mocks.fetch.mockReset();mocks.fetch.mockResolvedValue(publicWorkspace());document.title='Institución de prueba · Inicio';});
afterEach(cleanup);

describe('the address follows the answer on screen',()=>{
  it('gives each answer its own address and tab title, and Back returns to the menu',async()=>{
    const value=publicWorkspace();render(view());await screen.findByRole('button',{name:'Tema publicado 1'});
    expect(tema()).toBeNull();const entries=window.history.length;
    mocks.fetch.mockResolvedValueOnce({...reply('topic-1',value),nodes:[answer()]});
    fireEvent.click(screen.getByRole('button',{name:'Tema publicado 1'}));
    await screen.findByRole('heading',{name:answer().title});
    await vi.waitFor(()=>expect(tema()).toBe('topic-1'));
    expect(window.history.length).toBe(entries+1);
    expect(document.title).toBe(`${answer().title} · ${value.tenant.name}`);
    // The browser's Back: the address loses the topic and the menu comes back, without a new entry.
    mocks.fetch.mockResolvedValueOnce(reply('start',value));
    await act(async()=>{window.history.replaceState(window.history.state,'',window.location.pathname);window.dispatchEvent(new PopStateEvent('popstate'));});
    await screen.findByRole('heading',{name:node().title});
    expect(screen.queryByRole('heading',{name:answer().title})).not.toBeInTheDocument();
    expect(tema()).toBeNull();expect(window.history.length).toBe(entries+1);
    await vi.waitFor(()=>expect(document.title).toBe('Institución de prueba · Inicio'));
    expect(mocks.fetch.mock.calls.at(-1)![0]).toBe(`/api/public/tenants/qa-knowledge/institutional-assistant/nodes/start?revision=${value.revision}`);
  });

  it('opens the answer of a shared address without adding an entry, and names what comes next',async()=>{
    const value=publicWorkspace();
    window.history.replaceState(window.history.state,'','/?tema=topic-1');const entries=window.history.length;
    mocks.fetch.mockResolvedValueOnce(value).mockResolvedValueOnce({...reply('topic-1',value),nodes:[answer()]});
    render(view());
    await screen.findByRole('heading',{name:answer().title});
    await vi.waitFor(()=>expect(document.title).toBe(`${answer().title} · ${value.tenant.name}`));
    expect(tema()).toBe('topic-1');expect(window.history.length).toBe(entries);
    // The options after an answer have a heading of their own: one key reaches them with a screen reader.
    const next=screen.getByRole('heading',{level:4,name:'Opciones para seguir'});
    expect(next.closest('section')!.querySelector('[data-choice-options] button')).toHaveTextContent('Volver al inicio');
  });

  it('leaves the address alone in the administration panel',async()=>{
    const value=workspace();mocks.fetch.mockResolvedValue(value);
    render(view('admin'));await screen.findByTestId('institutional-assistant');
    expect(tema()).toBeNull();expect(document.title).toBe('Institución de prueba · Inicio');
  });
});
