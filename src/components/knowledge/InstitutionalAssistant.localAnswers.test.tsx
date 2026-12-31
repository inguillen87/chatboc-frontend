import React from 'react';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {reply,workspace} from '../../../tests/fixtures/institutional-assistant.synthetic';
const mocks=vi.hoisted(()=>({fetch:vi.fn()}));
vi.mock('@/utils/api',()=>({apiFetch:(...args:unknown[])=>mocks.fetch(...args)}));
import InstitutionalAssistant from './InstitutionalAssistant';

const PHONES=[{name:'Emergencias médicas',phone:'000 0001'}];
const ZONES=[{name:'Centro',lines:[{service:'Recolección de residuos',when:'lunes y jueves, de noche'}]},{name:'Barrio Norte',lines:[{service:'Poda',when:'agosto'}]}];
const AGENDAS=[{id:'licencia-de-conducir',name:'Licencia de conducir',place:'Av. Ejemplo 123',note:''}];
const route=(loaded:{phones?:unknown;zones?:unknown;agendas?:unknown})=>mocks.fetch.mockImplementation(async(path:string)=>{
  if(path.endsWith('/appointments'))return {agendas:loaded.agendas??[],ui:{title:'Sacar un turno',choose_day:'Elegí el día'}};
  if(path.endsWith('/help-lines'))return {lines:loaded.phones??[]};
  if(path.endsWith('/zone-calendar'))return {zones:loaded.zones??[]};
  const w=workspace({visibility:'public',can_edit:false});
  return path.endsWith('/answer')||path.includes('/nodes/')?reply('requirements',w):w;
});
const answers=()=>mocks.fetch.mock.calls.filter(call=>String(call[0]).endsWith('/answer')).length;
const ask=async(text:string)=>{
  const box=await screen.findByLabelText(workspace().ui.question);
  fireEvent.change(box,{target:{value:text}});
  fireEvent.submit(screen.getByRole('search',{name:'Consultar al asistente'}));
};
beforeEach(()=>{mocks.fetch.mockReset();});
afterEach(cleanup);

describe('what the organization loaded is answered in the reader without asking the assistant',()=>{
  it('shows the help phones as links that dial when someone writes «ayuda»',async()=>{
    route({phones:PHONES});
    render(<InstitutionalAssistant tenantSlug="qa-knowledge" mode="public"/>);
    await ask('Ayuda');
    expect(await screen.findByRole('heading',{name:'Teléfonos de ayuda'})).toBeInTheDocument();
    expect(screen.getByRole('link',{name:'000 0001'})).toHaveAttribute('href','tel:0000001');
    expect(answers()).toBe(0);
    fireEvent.click(screen.getByRole('button',{name:'Cerrar y seguir consultando'}));
    expect(screen.queryByRole('heading',{name:'Teléfonos de ayuda'})).not.toBeInTheDocument();
  });

  it('shows the zone that was asked, and offers the zones when none was named',async()=>{
    route({zones:ZONES});
    render(<InstitutionalAssistant tenantSlug="qa-knowledge" mode="public"/>);
    await ask('recolección Centro');
    expect(await screen.findByRole('heading',{name:'Zona Centro'})).toBeInTheDocument();
    expect(screen.getByText('lunes y jueves, de noche.',{exact:false})).toBeInTheDocument();
    await ask('poda');
    expect(await screen.findByRole('heading',{name:'¿De qué zona?'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Barrio Norte'}));
    expect(screen.getByRole('heading',{name:'Zona Barrio Norte'})).toBeInTheDocument();
    expect(answers()).toBe(0);
  });

  it('offers the way to book when someone writes «turno» and the organization has agendas',async()=>{
    route({agendas:AGENDAS});
    render(<InstitutionalAssistant tenantSlug="qa-knowledge" mode="public"/>);
    await ask('Quiero sacar un turno');
    expect(await screen.findByRole('heading',{name:'Sacar un turno'})).toBeInTheDocument();
    expect(screen.getByText('Licencia de conducir (Av. Ejemplo 123)')).toBeInTheDocument();
    expect(screen.getByRole('link',{name:'Elegí el día'})).toHaveAttribute('href','/t/qa-knowledge/turnos');
    expect(answers()).toBe(0);
    fireEvent.click(screen.getByRole('button',{name:'Cerrar y seguir consultando'}));
    expect(screen.queryByRole('heading',{name:'Sacar un turno'})).not.toBeInTheDocument();
  });

  it('asks the assistant as always when nothing was loaded, or the message is a claim',async()=>{
    route({});
    render(<InstitutionalAssistant tenantSlug="qa-knowledge" mode="public"/>);
    await ask('ayuda');
    await waitFor(()=>expect(answers()).toBe(1));
    expect(screen.queryByRole('heading',{name:'Teléfonos de ayuda'})).not.toBeInTheDocument();
    await ask('recolección Centro');
    await waitFor(()=>expect(answers()).toBe(2));
    expect(screen.queryByRole('heading',{name:'Zona Centro'})).not.toBeInTheDocument();
    await ask('turno');
    await waitFor(()=>expect(answers()).toBe(3));
    expect(screen.queryByRole('heading',{name:'Sacar un turno'})).not.toBeInTheDocument();
  });

  it('does not look anything up for an ordinary question',async()=>{
    route({phones:PHONES,zones:ZONES,agendas:AGENDAS});
    render(<InstitutionalAssistant tenantSlug="qa-knowledge" mode="public"/>);
    await ask('no pasó la recolección en Centro');
    await waitFor(()=>expect(answers()).toBe(1));
    await ask('perdí mi turno de ayer');
    await waitFor(()=>expect(answers()).toBe(2));
    expect(mocks.fetch.mock.calls.some(call=>/help-lines|zone-calendar|appointments/.test(String(call[0])))).toBe(false);
  });
});
