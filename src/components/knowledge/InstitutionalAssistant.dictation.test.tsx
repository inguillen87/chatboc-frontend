import React from 'react';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {workspace,reply} from '../../../tests/fixtures/institutional-assistant.synthetic';
const transport=vi.hoisted(()=>({fetch:vi.fn()}));
vi.mock('@/utils/api',()=>({apiFetch:(...args:unknown[])=>transport.fetch(...args)}));
import InstitutionalAssistant from '@/components/knowledge/InstitutionalAssistant';

class FakeRecognition{
  static last:FakeRecognition|null=null;
  lang='';interimResults=true;maxAlternatives=0;
  onresult:((event:unknown)=>void)|null=null;onerror:((event:unknown)=>void)|null=null;onend:(()=>void)|null=null;
  start=vi.fn(()=>{FakeRecognition.last=this;});stop=vi.fn(()=>{this.onend?.();});abort=vi.fn();
}
beforeEach(()=>{transport.fetch.mockReset();FakeRecognition.last=null;});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});

describe('dictating a question',()=>{
  it('puts the spoken words in the field without sending them',async()=>{
    vi.stubGlobal('SpeechRecognition',FakeRecognition);
    const value=workspace({visibility:'public',can_edit:false});transport.fetch.mockResolvedValue(value);
    render(<InstitutionalAssistant tenantSlug={value.tenant.slug} mode="public"/>);
    const field=await screen.findByLabelText('Escribí tu consulta');
    const calls=transport.fetch.mock.calls.length;
    fireEvent.click(screen.getByRole('button',{name:'Dictar'}));
    expect(FakeRecognition.last?.lang).toBe('es-AR');
    expect(screen.getByRole('button',{name:'Terminar'})).toHaveAttribute('aria-pressed','true');
    act(()=>{FakeRecognition.last?.onresult?.({results:[[{transcript:'  necesito   el certificado '}]]});FakeRecognition.last?.onend?.();});
    expect(field).toHaveValue('necesito el certificado');
    expect(screen.getByRole('button',{name:'Dictar'})).toHaveAttribute('aria-pressed','false');
    expect(transport.fetch.mock.calls.length).toBe(calls);
  });
  it('explains a blocked microphone and is absent where the browser cannot listen',async()=>{
    vi.stubGlobal('SpeechRecognition',FakeRecognition);
    const value=workspace({visibility:'public',can_edit:false});transport.fetch.mockResolvedValue(value);
    const first=render(<InstitutionalAssistant tenantSlug={value.tenant.slug} mode="public"/>);
    await screen.findByLabelText('Escribí tu consulta');
    fireEvent.click(screen.getByRole('button',{name:'Dictar'}));
    act(()=>{FakeRecognition.last?.onerror?.({error:'not-allowed'});FakeRecognition.last?.onend?.();});
    expect(screen.getByText('Para dictar, permití el uso del micrófono en el navegador.')).toBeInTheDocument();
    first.unmount();vi.unstubAllGlobals();
    render(<InstitutionalAssistant tenantSlug={value.tenant.slug} mode="public"/>);
    await screen.findByLabelText('Escribí tu consulta');
    expect(screen.queryByRole('button',{name:'Dictar'})).toBeNull();
  });

  it('does a spoken command instead of writing it (reduced mobility)',async()=>{
    vi.stubGlobal('SpeechRecognition',FakeRecognition);
    const value=workspace({visibility:'public',can_edit:false});transport.fetch.mockResolvedValueOnce(value);
    render(<InstitutionalAssistant tenantSlug={value.tenant.slug} mode="public"/>);
    const field=await screen.findByLabelText('Escribí tu consulta');
    const first=value.knowledge!.initial.actions[0];
    transport.fetch.mockResolvedValueOnce(reply('requirements',value));
    fireEvent.click(screen.getByRole('button',{name:'Dictar'}));
    act(()=>{FakeRecognition.last?.onresult?.({results:[[{transcript:`opción ${first.code}`}]]});FakeRecognition.last?.onend?.();});
    expect(field).toHaveValue('');
    expect(await screen.findByRole('button',{name:'Hacer otra consulta'})).toBeInTheDocument();
    expect(JSON.stringify(transport.fetch.mock.calls.at(-1))).toContain(first.target);
  });
  it('sends the question by itself after dictating when «Enviar al dictar» is on',async()=>{
    vi.stubGlobal('SpeechRecognition',FakeRecognition);
    window.localStorage.setItem('chatboc.a11y.autosend','1');
    try{
      const value=workspace({visibility:'public',can_edit:false});transport.fetch.mockResolvedValueOnce(value);
      render(<InstitutionalAssistant tenantSlug={value.tenant.slug} mode="public"/>);
      await screen.findByLabelText('Escribí tu consulta');
      const calls=transport.fetch.mock.calls.length;
      transport.fetch.mockResolvedValueOnce(reply('requirements',value));
      fireEvent.click(screen.getByRole('button',{name:'Dictar'}));
      act(()=>{FakeRecognition.last?.onresult?.({results:[[{transcript:'¿qué requisitos hay para el trámite?'}]]});FakeRecognition.last?.onend?.();});
      await act(async()=>{await new Promise(resolve=>setTimeout(resolve,10));});
      expect(transport.fetch.mock.calls.length).toBe(calls+1);
    }finally{window.localStorage.removeItem('chatboc.a11y.autosend');}
  });
});
