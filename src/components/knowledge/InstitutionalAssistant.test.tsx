import React from 'react';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {workspace,node,reply} from '../../../tests/fixtures/institutional-assistant.synthetic';
const mocks=vi.hoisted(()=>({fetch:vi.fn()}));
vi.mock('@/utils/api',()=>({apiFetch:(...args:unknown[])=>mocks.fetch(...args)}));
import InstitutionalAssistant from './InstitutionalAssistant';
const deferred=()=>{let resolve!:(value:any)=>void,reject!:(reason:unknown)=>void;const promise=new Promise<any>((r,j)=>{resolve=r;reject=j;});return{promise,resolve,reject};};
const view=(slug='qa-knowledge',sessionKey='actor-a')=><InstitutionalAssistant tenantSlug={slug} sessionKey={sessionKey}/>;
beforeEach(()=>{mocks.fetch.mockReset();mocks.fetch.mockResolvedValue(workspace());});afterEach(cleanup);
describe('institutional workspace inside the application',()=>{
 it('uses the verified organization, canonical answer and source labels',async()=>{
  render(view());await screen.findByRole('heading',{name:'Información y orientación'});
  expect(screen.getByText('Institución de prueba')).toBeVisible();expect(screen.getByText(node().text)).toBeVisible();
  mocks.fetch.mockResolvedValueOnce(reply());fireEvent.click(screen.getByRole('button',{name:'1 Consultar requisitos'}));
  expect(await screen.findByRole('heading',{name:'Requisitos de la consulta'})).toBeVisible();
  expect(screen.getByRole('link',{name:'Referencia institucional'})).toHaveAttribute('href','https://example.org/informacion');
  expect(screen.queryByText(node().text)).not.toBeInTheDocument();
 });
 it('submits a typed question once and shows the canonical response',async()=>{
  render(view());await screen.findByLabelText('Escribí tu consulta');const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);
  fireEvent.change(screen.getByLabelText('Escribí tu consulta'),{target:{value:'¿Qué documentos necesito?'}});
  const form=screen.getByLabelText('Escribí tu consulta').closest('form')!;fireEvent.submit(form);fireEvent.submit(form);
  expect(mocks.fetch).toHaveBeenCalledTimes(2);expect(mocks.fetch.mock.calls[1][1].body.question).toBe('¿Qué documentos necesito?');
  await act(async()=>{pending.resolve(reply());await pending.promise;});expect(await screen.findByRole('heading',{name:'Requisitos de la consulta'})).toBeVisible();
 });
 it('removes answers after rejection and recovers only by a fresh read',async()=>{
  render(view());await screen.findByText(node().text);mocks.fetch.mockRejectedValueOnce(new Error('PRIVATE BODY'));
  fireEvent.click(screen.getByRole('button',{name:'1 Consultar requisitos'}));await screen.findByRole('alert');
  expect(screen.queryByText(node().text)).not.toBeInTheDocument();expect(screen.queryByText('PRIVATE BODY')).not.toBeInTheDocument();
  mocks.fetch.mockResolvedValueOnce(workspace());fireEvent.click(screen.getByRole('button',{name:'Volver a consultar'}));await screen.findByText(node().text);
 });
 it('preserves canonical content after a cold node read and retries that same revision only on a click',async()=>{
  render(view());await screen.findByText(node().text);mocks.fetch.mockRejectedValueOnce({status:503,body:{detail:'PRIVATE BODY'}});
  fireEvent.click(screen.getByRole('button',{name:'1 Consultar requisitos'}));await screen.findByRole('alert');
  expect(screen.getByText(node().text)).toBeVisible();expect(screen.getByText('Institución de prueba')).toBeVisible();
  expect(screen.queryByText('PRIVATE BODY')).not.toBeInTheDocument();expect(mocks.fetch).toHaveBeenCalledTimes(2);
  const failed=mocks.fetch.mock.calls[1];mocks.fetch.mockResolvedValueOnce(reply());
  fireEvent.click(screen.getByRole('button',{name:'Volver a consultar'}));
  expect(await screen.findByRole('heading',{name:'Requisitos de la consulta'})).toBeVisible();
  expect(mocks.fetch.mock.calls[2]).toEqual(failed);expect(failed[1].method).toBe('GET');
 });
 it('keeps a failed typed question and retries the same POST only after an explicit click',async()=>{
  render(view());await screen.findByText(node().text);mocks.fetch.mockRejectedValueOnce({status:503});
  const input=screen.getByLabelText('Escribí tu consulta');fireEvent.change(input,{target:{value:'¿Qué documentos necesito?'}});
  fireEvent.submit(input.closest('form')!);await screen.findByRole('alert');
  expect(input).toHaveValue('¿Qué documentos necesito?');expect(screen.getByText(node().text)).toBeVisible();
  expect(mocks.fetch).toHaveBeenCalledTimes(2);const failed=mocks.fetch.mock.calls[1];
  mocks.fetch.mockResolvedValueOnce(reply());fireEvent.click(screen.getByRole('button',{name:'Volver a consultar'}));
  await screen.findByRole('heading',{name:'Requisitos de la consulta'});expect(mocks.fetch.mock.calls[2]).toEqual(failed);
  expect(failed[1].method).toBe('POST');expect(input).toHaveValue('');
 });
 it('lets an edited failed question become a new request instead of sending the old input',async()=>{
  render(view());await screen.findByText(node().text);mocks.fetch.mockRejectedValueOnce({status:503});
  const input=screen.getByLabelText('Escribí tu consulta');fireEvent.change(input,{target:{value:'Pregunta anterior'}});
  fireEvent.submit(input.closest('form')!);await screen.findByRole('alert');
  fireEvent.change(input,{target:{value:'Pregunta corregida'}});expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  mocks.fetch.mockResolvedValueOnce(reply());fireEvent.submit(input.closest('form')!);await screen.findByRole('heading',{name:'Requisitos de la consulta'});
  expect(mocks.fetch.mock.calls[2][1].body.question).toBe('Pregunta corregida');
 });
 it.each([401,403,412])('requires a fresh read after answer HTTP %s instead of retrying its revision',async status=>{
  render(view());await screen.findByText(node().text);mocks.fetch.mockRejectedValueOnce({status});
  fireEvent.click(screen.getByRole('button',{name:'1 Consultar requisitos'}));await screen.findByRole('alert');
  expect(screen.queryByText(node().text)).not.toBeInTheDocument();mocks.fetch.mockResolvedValueOnce(workspace());
  fireEvent.click(screen.getByRole('button',{name:'Volver a consultar'}));await screen.findByText(node().text);
  expect(mocks.fetch.mock.calls[2][0]).toBe('/api/admin/tenants/qa-knowledge/institutional-assistant');
 });
 it('removes failed input and retained private answers when the actor changes',async()=>{
  const mounted=render(view());await screen.findByText(node().text);mocks.fetch.mockRejectedValueOnce({status:503});
  const input=screen.getByLabelText('Escribí tu consulta');fireEvent.change(input,{target:{value:'Consulta privada anterior'}});
  fireEvent.submit(input.closest('form')!);await screen.findByRole('alert');
  mocks.fetch.mockResolvedValueOnce(workspace({tenant:{id:701,slug:'qa-knowledge',name:'Nueva sesión'}}));
  mounted.rerender(view('qa-knowledge','actor-b'));await screen.findByText('Nueva sesión');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();expect(screen.getByLabelText('Escribí tu consulta')).toHaveValue('');
  expect(screen.queryByText('Consulta privada anterior')).not.toBeInTheDocument();
 });
 it('does not restore a response after switching the verified actor',async()=>{
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);const mounted=render(view());
  mocks.fetch.mockResolvedValueOnce(workspace({tenant:{id:701,slug:'qa-knowledge',name:'Nueva sesión'}}));mounted.rerender(view('qa-knowledge','actor-b'));
  await screen.findByText('Nueva sesión');await act(async()=>{pending.resolve(workspace());await pending.promise;});expect(screen.queryByText('Institución de prueba')).not.toBeInTheDocument();
 });
 it('requires confirmation before publication and verifies readback',async()=>{
  render(view());await screen.findByRole('button',{name:'Habilitar en el agente'});fireEvent.click(screen.getByRole('button',{name:'Habilitar en el agente'}));
  expect(mocks.fetch).toHaveBeenCalledOnce();fireEvent.click(screen.getByRole('button',{name:'Cancelar'}));expect(mocks.fetch).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button',{name:'Habilitar en el agente'}));mocks.fetch.mockResolvedValue(workspace({revision:'c'.repeat(64),visibility:'public'}));
  fireEvent.click(screen.getByRole('button',{name:'Confirmar cambio'}));expect(await screen.findByRole('button',{name:'Retirar del agente'})).toBeVisible();
  expect(mocks.fetch.mock.calls[1][1].method).toBe('PUT');expect(mocks.fetch.mock.calls[2][1].method).toBe('GET');
 });
 it('does not re-send an uncertain publication',async()=>{
  render(view());await screen.findByRole('button',{name:'Habilitar en el agente'});fireEvent.click(screen.getByRole('button',{name:'Habilitar en el agente'}));
  mocks.fetch.mockRejectedValueOnce(new Error('network'));fireEvent.click(screen.getByRole('button',{name:'Confirmar cambio'}));await screen.findByRole('alert');
  expect(mocks.fetch).toHaveBeenCalledTimes(2);expect(screen.queryByRole('button',{name:'Confirmar cambio'})).not.toBeInTheDocument();
  mocks.fetch.mockResolvedValueOnce(workspace());fireEvent.click(screen.getByRole('button',{name:'Volver a consultar'}));await screen.findByText(node().text);
  expect(mocks.fetch.mock.calls[2][1].method).toBe('GET');
 });
 it('offers larger type without changing the answer or making requests',async()=>{render(view());await screen.findByText(node().text);fireEvent.click(screen.getByRole('button',{name:'Texto ampliado'}));expect(screen.getByTestId('institutional-assistant')).toHaveClass('institutional-assistant--large');expect(mocks.fetch).toHaveBeenCalledOnce();});
 it('remembers enlarged text for the next visit and shows its name next to the icon',async()=>{const first=render(view());await screen.findByText(node().text);const toggle=screen.getByRole('button',{name:'Texto ampliado'});expect(toggle).toHaveTextContent('Texto ampliado');fireEvent.click(toggle);first.unmount();render(view());await screen.findByText(node().text);expect(screen.getByRole('button',{name:'Texto ampliado'})).toHaveAttribute('aria-pressed','true');expect(screen.getByTestId('institutional-assistant')).toHaveClass('institutional-assistant--large');});
 it('does not create a workspace without a verified session',()=>{render(<InstitutionalAssistant tenantSlug="qa-knowledge"/>);expect(mocks.fetch).not.toHaveBeenCalled();});
 it('shows the first access denial without exposing a private response body and retries a fresh read',async()=>{
  mocks.fetch.mockRejectedValueOnce({status:403,body:{detail:'PRIVATE BODY'}});render(view());
  expect(await screen.findByRole('alert')).toHaveTextContent('No tenés acceso al conocimiento de esta organización');
  expect(screen.queryByText('PRIVATE BODY')).not.toBeInTheDocument();expect(screen.queryByText(node().text)).not.toBeInTheDocument();
  mocks.fetch.mockResolvedValueOnce(workspace());fireEvent.click(screen.getByRole('button',{name:'Reintentar'}));
  expect(await screen.findByText(node().text)).toBeVisible();expect(mocks.fetch).toHaveBeenCalledTimes(2);
 });
 it('shows an observable initial read failure instead of leaving the console blank',async()=>{
  mocks.fetch.mockRejectedValueOnce(new Error('PRIVATE BODY'));render(view());
  expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar el conocimiento');
  expect(screen.getByRole('button',{name:'Reintentar'})).toBeEnabled();expect(screen.queryByText('PRIVATE BODY')).not.toBeInTheDocument();
 });
});
describe('source evidence and inclusive navigation',()=>{
 it('shows the supplied choice codes once, keeps emoji decorative and preserves canonical navigation',async()=>{
  const value=workspace({visibility:'public',can_edit:false});
  value.knowledge!.initial.actions=[{code:'5',label:'🚗 Oblea del auto',target:'requirements'},{code:'9',label:'🏠 Volver al menú',target:'start'}];
  mocks.fetch.mockResolvedValueOnce(value);render(<InstitutionalAssistant tenantSlug="qa-knowledge" mode="public"/>);
  const car=await screen.findByRole('button',{name:'Oblea del auto'}),home=screen.getByRole('button',{name:'Volver al menú'});
  expect(car).toBeVisible();expect(home).toBeVisible();expect(car).not.toHaveAttribute('aria-label');
  expect(car.querySelector('.institutional-assistant__pictogram')).toHaveTextContent('🚗');
  expect(car.querySelector('img.institutional-assistant__picto')).toHaveAttribute('alt', '');
  mocks.fetch.mockResolvedValueOnce(reply('requirements',value));fireEvent.click(car);
  await screen.findByRole('heading',{name:'Requisitos de la consulta'});
  expect(mocks.fetch.mock.calls[1][0]).toBe(`/api/public/tenants/qa-knowledge/institutional-assistant/nodes/requirements?revision=${value.revision}`);
  expect(mocks.fetch.mock.calls[1][1].method).toBe('GET');
 });
 it('paginates a three-node answer locally and sends only the selected canonical destination',async()=>{
  const value=workspace({ui:{...workspace().ui,more_options:'Más opciones',previous_options:'Opciones anteriores',options_page:'Opciones: grupo {current} de {total}'}});
  mocks.fetch.mockResolvedValue(value);render(view());await screen.findByText(node().text);
  const nodes=[node('requirements'),node('other'),node('last')];nodes[1].title='Otro tema';nodes[2].title='Último tema';
  nodes.forEach((n,i)=>n.actions=Array.from({length:i===2?3:4},(_,j)=>({code:String(j),label:`Consulta ${i*4+j+1}`,target:`target-${i*4+j}`})));
  mocks.fetch.mockResolvedValueOnce({...reply(),nodes});const input=screen.getByLabelText('Escribí tu consulta');
  fireEvent.change(input,{target:{value:'Consulta sobre tres temas'}});fireEvent.submit(input.closest('form')!);await screen.findByRole('heading',{name:'Último tema'});
  expect(screen.getByRole('status')).toHaveTextContent('grupo 1 de 3');fireEvent.click(screen.getByRole('button',{name:'Más opciones'}));
  expect(screen.getByRole('button',{name:'0 Consulta 5'})).toHaveFocus();fireEvent.click(screen.getByRole('button',{name:'Más opciones'}));
  expect(screen.getByRole('heading',{name:'Otro tema'})).toBeVisible();expect(mocks.fetch).toHaveBeenCalledTimes(2);
  const final=reply('target-10');final.nodes[0].title='Destino elegido';
  mocks.fetch.mockResolvedValueOnce(final);fireEvent.click(screen.getByRole('button',{name:'2 Consulta 11'}));await screen.findByRole('heading',{name:'Destino elegido'});
  expect(mocks.fetch.mock.calls[2][0]).toContain('/nodes/target-10?revision=');expect(screen.queryByRole('button',{name:'Más opciones'})).not.toBeInTheDocument();
 });
 it('presents supplied lists as reading lists without changing the source citation',async()=>{
  const value=workspace();value.knowledge!.initial.text='Documentos para consultar.\n\n• Original legible\n• <img src=x onerror=literal()>\n\nPasos de consulta.\n1. Reuní la documentación\n2. Consultá con el equipo';
  mocks.fetch.mockResolvedValue(value);const mounted=render(view());await screen.findByText('Documentos para consultar.');
  const prose=mounted.container.querySelector('.institutional-assistant__prose')!;
  expect(Array.from(prose.children,element=>element.tagName)).toEqual(['P','UL','P','OL']);
  expect(prose.querySelectorAll('li')).toHaveLength(4);expect(prose).toHaveTextContent('<img src=x onerror=literal()>');expect(prose.querySelector('img')).toBeNull();
  expect(screen.getByText('Información institucional de prueba')).toBeInTheDocument();expect(mocks.fetch).toHaveBeenCalledOnce();
 });
 it('keeps distinct options even when they lead to the same next menu',async()=>{
  const value=workspace();value.knowledge!.initial.actions=[{code:'1',label:'Para mí',target:'requirements'},{code:'2',label:'Para una persona que acompaño',target:'requirements'}];
  mocks.fetch.mockResolvedValue(value);render(view());
  expect(await screen.findByRole('button',{name:'1 Para mí'})).toBeVisible();expect(screen.getByRole('button',{name:'2 Para una persona que acompaño'})).toBeVisible();
 });
 it('renders supplied evidence text as text, not active HTML',async()=>{
  const value=workspace();value.knowledge!.initial.sources[0].excerpts=[{page:1,text:'<script>source</script> Texto de la fuente.'}];
  mocks.fetch.mockResolvedValue(value);const mounted=render(view());await screen.findByText(node().text);
  expect(mounted.container.querySelectorAll('script')).toHaveLength(0);expect(screen.getByText('<script>source</script> Texto de la fuente.')).toBeInTheDocument();
 });
});
describe('published institution view',()=>{
 it('serves the same published content without management controls or panel credentials',async()=>{
  mocks.fetch.mockResolvedValue(workspace({visibility:'public',can_edit:false}));
  render(<InstitutionalAssistant tenantSlug="qa-knowledge" mode="public"/>);
  await screen.findByText(node().text);
  expect(screen.queryByRole('button',{name:'Incorporar conocimiento'})).not.toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Habilitar en el agente'})).not.toBeInTheDocument();
  expect(mocks.fetch.mock.calls[0][0]).toBe('/api/public/tenants/qa-knowledge/institutional-assistant');
  expect(mocks.fetch.mock.calls[0][1]).toMatchObject({skipAuth:true,omitEntityToken:true,omitCredentials:true,persistTenantSlug:false});
 });
 it('does not show a private response on the public institution page',async()=>{
  mocks.fetch.mockResolvedValue(workspace());
  const mounted=render(<InstitutionalAssistant tenantSlug="qa-knowledge" mode="public"/>);
  await act(async()=>{await Promise.resolve();});
  expect(mounted.container).not.toHaveTextContent(node().text);
  expect(screen.getByRole('alert')).toHaveTextContent('No pudimos cargar el conocimiento');
 });
});

describe('asynchronous reading focus',()=>{
 let frames:FrameRequestCallback[];
 const runFrames=()=>act(()=>{frames.splice(0).forEach(frame=>frame(0));});
 const chromiumDisabledBlur=(input:HTMLElement)=>{
  const control=input as HTMLTextAreaElement;
  // jsdom does not blur disabled controls. Restore disabled during native blur
  // so focusout observes the same target, state and BODY transition as Chromium.
  control.addEventListener('blur',()=>{control.disabled=true;},{once:true});
  control.disabled=false;control.blur();
 };
 const withOutside=(slug='qa-knowledge',session='actor-a')=><><label>Otra tarea<input/></label>{view(slug,session)}</>;
 beforeEach(()=>{
  frames=[];
  vi.spyOn(globalThis,'requestAnimationFrame').mockImplementation(callback=>{frames.push(callback);return frames.length;});
  vi.spyOn(globalThis,'cancelAnimationFrame').mockImplementation(()=>{});
 });
 afterEach(()=>vi.restoreAllMocks());
 it.each(['success','error'] as const)('keeps a field chosen while a canonical answer %s is pending',async outcome=>{
  const user=userEvent.setup();render(withOutside());await screen.findByText(node().text);
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);
  await user.click(screen.getByRole('button',{name:'1 Consultar requisitos'}));
  const outside=screen.getByLabelText('Otra tarea');await user.click(outside);await user.type(outside,'Trabajo conservado');
  await act(async()=>{if(outcome==='success')pending.resolve(reply());else pending.reject({status:503});await pending.promise.catch(()=>{});});
  if(outcome==='success')await screen.findByRole('heading',{name:'Requisitos de la consulta'});else await screen.findByRole('alert');
  runFrames();expect(outside).toHaveFocus();expect(outside).toHaveValue('Trabajo conservado');
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
 });
 it('keeps a field chosen while a fresh recovery read is pending',async()=>{
  const user=userEvent.setup();mocks.fetch.mockRejectedValueOnce({status:403});render(withOutside());
  const retry=await screen.findByRole('button',{name:'Reintentar'}),pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);
  await user.click(retry);const outside=screen.getByLabelText('Otra tarea');await user.click(outside);
  await act(async()=>{pending.resolve(workspace());await pending.promise;});await screen.findByText(node().text);
  runFrames();expect(outside).toHaveFocus();expect(mocks.fetch).toHaveBeenCalledTimes(2);
 });
 it('focuses the canonical result after the focused menu control is retired',async()=>{
  const user=userEvent.setup();render(view());await screen.findByText(node().text);
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);
  const choice=screen.getByRole('button',{name:'1 Consultar requisitos'});choice.focus();await user.keyboard('{Enter}');
  expect(choice.isConnected).toBe(false);expect(document.body).toHaveFocus();
  await act(async()=>{pending.resolve(reply());await pending.promise;});
  const result=await screen.findByRole('heading',{name:'Requisitos de la consulta'});runFrames();expect(result).toHaveFocus();
  expect(mocks.fetch.mock.calls[1][0]).toContain('/nodes/requirements?revision=');
 });
 it('focuses the canonical result after a retained textarea submits with Enter',async()=>{
  const user=userEvent.setup();render(view());await screen.findByText(node().text);
  const input=screen.getByLabelText('Escribí tu consulta');await user.type(input,'Consulta por teclado');
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);await user.keyboard('{Enter}');
  expect(input).toHaveFocus();expect(input).toBeDisabled();
  await act(async()=>{pending.resolve(reply());await pending.promise;});runFrames();
  expect(screen.getByRole('heading',{name:'Requisitos de la consulta'})).toHaveFocus();
  expect(input).toHaveValue('');expect(mocks.fetch.mock.calls[1][1].body.question).toBe('Consulta por teclado');
 });
 it.each(['success','error'] as const)('restores owned focus after Chromium blurs the disabled textarea on %s',async outcome=>{
  const user=userEvent.setup();render(withOutside());await screen.findByText(node().text);
  const input=screen.getByLabelText('Escribí tu consulta');await user.type(input,'Consulta por teclado');
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);await user.keyboard('{Enter}');
  expect(input).toBeDisabled();chromiumDisabledBlur(input);expect(document.body).toHaveFocus();
  await act(async()=>{if(outcome==='success')pending.resolve(reply());else pending.reject({status:503});await pending.promise.catch(()=>{});});
  runFrames();expect(outcome==='success'?screen.getByRole('heading',{name:'Requisitos de la consulta'}):screen.getByRole('alert')).toHaveFocus();
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
 });
 it('does not reuse the disabled blur after the user focuses and leaves another field',async()=>{
  const user=userEvent.setup();render(withOutside());await screen.findByText(node().text);
  const input=screen.getByLabelText('Escribí tu consulta');await user.type(input,'Consulta por teclado');
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);await user.keyboard('{Enter}');chromiumDisabledBlur(input);
  const outside=screen.getByLabelText('Otra tarea');outside.focus();outside.blur();
  await act(async()=>{pending.resolve(reply());await pending.promise;});runFrames();expect(document.body).toHaveFocus();
 });
 it('does not restore focus after the retained enabled textarea is explicitly blurred before the result frame',async()=>{
  const user=userEvent.setup();render(view());await screen.findByText(node().text);
  const input=screen.getByLabelText('Escribí tu consulta');await user.type(input,'Consulta por teclado');
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);await user.keyboard('{Enter}');
  await act(async()=>{pending.resolve(reply());await pending.promise;});expect(input).not.toBeDisabled();input.blur();
  runFrames();expect(document.body).toHaveFocus();
 });
 it('focuses an owned error and the same-revision retry result without resending automatically',async()=>{
  const user=userEvent.setup();render(view());await screen.findByText(node().text);
  const failed=deferred();mocks.fetch.mockReturnValueOnce(failed.promise);await user.click(screen.getByRole('button',{name:'1 Consultar requisitos'}));
  await act(async()=>{failed.reject({status:503});await failed.promise.catch(()=>{});});runFrames();
  expect(screen.getByRole('alert')).toHaveFocus();expect(mocks.fetch).toHaveBeenCalledTimes(2);
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);await user.click(screen.getByRole('button',{name:'Volver a consultar'}));
  await act(async()=>{pending.resolve(reply());await pending.promise;});runFrames();
  expect(screen.getByRole('heading',{name:'Requisitos de la consulta'})).toHaveFocus();
  expect(mocks.fetch.mock.calls[2]).toEqual(mocks.fetch.mock.calls[1]);
 });
 it('does not steal focus when the user leaves after the result renders but before its frame',async()=>{
  const user=userEvent.setup();render(withOutside());await screen.findByText(node().text);
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);await user.click(screen.getByRole('button',{name:'1 Consultar requisitos'}));
  await act(async()=>{pending.resolve(reply());await pending.promise;});await screen.findByRole('heading',{name:'Requisitos de la consulta'});
  const outside=screen.getByLabelText('Otra tarea');await user.click(outside);runFrames();expect(outside).toHaveFocus();
 });
 it('does not infer ownership from BODY after the user chose and then left another field',async()=>{
  const user=userEvent.setup();render(withOutside());await screen.findByText(node().text);
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);await user.click(screen.getByRole('button',{name:'1 Consultar requisitos'}));
  const outside=screen.getByLabelText('Otra tarea');await user.click(outside);outside.blur();expect(document.body).toHaveFocus();
  await act(async()=>{pending.resolve(reply());await pending.promise;});runFrames();expect(document.body).toHaveFocus();
 });
 it('does not borrow focus from an external field for a click that did not focus its button',async()=>{
  render(withOutside());await screen.findByText(node().text);const outside=screen.getByLabelText('Otra tarea');outside.focus();
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);fireEvent.click(screen.getByRole('button',{name:'1 Consultar requisitos'}));
  outside.blur();await act(async()=>{pending.resolve(reply());await pending.promise;});runFrames();expect(document.body).toHaveFocus();
 });
 it('keeps external focus during an explicit same-revision answer retry',async()=>{
  const user=userEvent.setup();render(withOutside());await screen.findByText(node().text);
  mocks.fetch.mockRejectedValueOnce({status:503});await user.click(screen.getByRole('button',{name:'1 Consultar requisitos'}));await screen.findByRole('alert');runFrames();
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);await user.click(screen.getByRole('button',{name:'Volver a consultar'}));
  const outside=screen.getByLabelText('Otra tarea');await user.click(outside);
  await act(async()=>{pending.resolve(reply());await pending.promise;});runFrames();expect(outside).toHaveFocus();
  expect(mocks.fetch.mock.calls[2]).toEqual(mocks.fetch.mock.calls[1]);
 });
 it('retires a queued frame when a newer canonical request starts',async()=>{
  const user=userEvent.setup();render(view());await screen.findByText(node().text);
  mocks.fetch.mockResolvedValueOnce(reply());await user.click(screen.getByRole('button',{name:'1 Consultar requisitos'}));
  await screen.findByRole('heading',{name:'Requisitos de la consulta'});const oldFrame=frames.at(-1)!;
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);await user.click(screen.getByRole('button',{name:'9 Volver al menú'}));
  act(()=>oldFrame(0));expect(document.body).toHaveFocus();
  await act(async()=>{pending.resolve(reply('start'));await pending.promise;});runFrames();
  expect(screen.getByRole('heading',{name:node().title})).toHaveFocus();expect(mocks.fetch).toHaveBeenCalledTimes(3);
 });
 it.each(['actor','tenant'] as const)('retires a deferred result and its focus on %s change',async change=>{
  const user=userEvent.setup(),mounted=render(withOutside());await screen.findByText(node().text);
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);await user.click(screen.getByRole('button',{name:'1 Consultar requisitos'}));
  const fresh=workspace({tenant:{id:change==='tenant'?702:701,slug:change==='tenant'?'another-organization':'qa-knowledge',name:'Organización vigente'}});
  fresh.knowledge!.initial.title='Menú vigente';mocks.fetch.mockResolvedValueOnce(fresh);
  mounted.rerender(withOutside(fresh.tenant.slug,change==='actor'?'actor-b':'actor-a'));await screen.findByText('Organización vigente');
  const outside=screen.getByLabelText('Otra tarea');await user.click(outside);
  await act(async()=>{pending.resolve(reply());await pending.promise;});runFrames();
  expect(outside).toHaveFocus();expect(screen.getByRole('heading',{name:'Menú vigente'})).toBeVisible();
  expect(screen.queryByRole('heading',{name:'Requisitos de la consulta'})).not.toBeInTheDocument();
 });
 it('does not focus a retired answer after unmounting while its request is pending',async()=>{
  const user=userEvent.setup(),mounted=render(withOutside());await screen.findByText(node().text);
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);await user.click(screen.getByRole('button',{name:'1 Consultar requisitos'}));
  mounted.rerender(<label>Otra tarea<input/></label>);const outside=screen.getByLabelText('Otra tarea');await user.click(outside);
  await act(async()=>{pending.resolve(reply());await pending.promise;});runFrames();expect(outside).toHaveFocus();
  expect(screen.queryByRole('heading',{name:'Requisitos de la consulta'})).not.toBeInTheDocument();
 });
 it.each([false,true])('handles a deferred import parse error with external focus %s',async leave=>{
  const user=userEvent.setup(),mounted=render(withOutside());await screen.findByText(node().text);
  await user.type(screen.getByLabelText('Escribí tu consulta'),'Borrador conservado');
  const trigger=screen.getByRole('button',{name:'Incorporar conocimiento'});await user.click(trigger);
  const pending=deferred(),file=new File(['invalid JSON'],'knowledge.json',{type:'application/json'});
  Object.defineProperty(file,'text',{value:()=>pending.promise});
  fireEvent.change(mounted.container.querySelector('input[type=file]')!,{target:{files:[file]}});
  const outside=screen.getByLabelText('Otra tarea');if(leave)await user.click(outside);
  await act(async()=>{pending.resolve('invalid JSON');await pending.promise;});await screen.findByRole('alert');runFrames();
  if(leave)expect(outside).toHaveFocus();else expect(screen.getByRole('alert')).toHaveFocus();
  expect(screen.getByText('Institución de prueba')).toBeVisible();expect(screen.getByLabelText('Escribí tu consulta')).toHaveValue('Borrador conservado');
  expect(mocks.fetch).toHaveBeenCalledOnce();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
 });
 it.each([false,true])('handles a deferred confirmation error after its own close-focus transfer with external focus %s',async leave=>{
  const user=userEvent.setup();render(withOutside());await screen.findByText(node().text);
  await user.click(screen.getByRole('button',{name:'Habilitar en el agente'}));
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);
  await user.click(screen.getByRole('button',{name:'Confirmar cambio'}));
  await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  const page=screen.getByRole('heading',{name:'Información y orientación'});await waitFor(()=>expect(page).toHaveFocus());
  const outside=screen.getByLabelText('Otra tarea');if(leave)await user.click(outside);
  await act(async()=>{pending.reject(new Error('unconfirmed write'));await pending.promise.catch(()=>{});});await screen.findByRole('alert');runFrames();
  if(leave)expect(outside).toHaveFocus();else expect(screen.getByRole('alert')).toHaveFocus();
  expect(mocks.fetch).toHaveBeenCalledTimes(2);expect(mocks.fetch.mock.calls[1][1].method).toBe('PUT');
  expect(screen.queryByRole('button',{name:'Confirmar cambio'})).not.toBeInTheDocument();
 });
 it.each([false,true])('recognizes the connected enabled review control blur during its own close with external focus %s',async leave=>{
  const user=userEvent.setup();render(withOutside());await screen.findByText(node().text);
  await user.click(screen.getByRole('button',{name:'Habilitar en el agente'}));
  const confirm=screen.getByRole('button',{name:'Confirmar cambio'}),pending=deferred();
  mocks.fetch.mockImplementationOnce(()=>{expect(confirm.isConnected).toBe(true);expect(confirm).not.toBeDisabled();confirm.blur();return pending.promise;});
  await user.click(confirm);await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  const outside=screen.getByLabelText('Otra tarea');if(leave){outside.focus();outside.blur();}
  await act(async()=>{pending.reject(new Error('unconfirmed write'));await pending.promise.catch(()=>{});});runFrames();
  if(leave)expect(document.body).toHaveFocus();else expect(screen.getByRole('alert')).toHaveFocus();
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
 });
 it.each(['owned','outside','page-blur'] as const)('recognizes retirement of the page heading receiving our review focus in %s',async disposition=>{
  const user=userEvent.setup();render(withOutside());await screen.findByText(node().text);
  await user.click(screen.getByRole('button',{name:'Habilitar en el agente'}));
  const pending=deferred();mocks.fetch.mockReturnValueOnce(pending.promise);await user.click(screen.getByRole('button',{name:'Confirmar cambio'}));
  const page=screen.getByRole('heading',{name:'Información y orientación'});await waitFor(()=>expect(page).toHaveFocus());
  const section=page.closest('section')!,remove=section.removeChild.bind(section);let retiredHeading=false;
  vi.spyOn(section,'removeChild').mockImplementation(child=>{if(child.contains(page)){retiredHeading=true;page.blur();}return remove(child);});
  const outside=screen.getByLabelText('Otra tarea');if(disposition==='outside'){outside.focus();outside.blur();}else if(disposition==='page-blur')page.blur();
  await act(async()=>{pending.reject(new Error('unconfirmed write'));await pending.promise.catch(()=>{});});runFrames();
  expect(retiredHeading).toBe(true);
  if(disposition==='owned')expect(screen.getByRole('alert')).toHaveFocus();else expect(document.body).toHaveFocus();
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
 });
 it('keeps external focus through a successful confirmation and verified fresh read',async()=>{
  const user=userEvent.setup();render(withOutside());await screen.findByText(node().text);
  await user.click(screen.getByRole('button',{name:'Habilitar en el agente'}));
  const pending=deferred(),fresh=workspace({revision:'c'.repeat(64),visibility:'public'});
  mocks.fetch.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(fresh);
  await user.click(screen.getByRole('button',{name:'Confirmar cambio'}));await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  await waitFor(()=>expect(screen.getByRole('heading',{name:'Información y orientación'})).toHaveFocus());
  const outside=screen.getByLabelText('Otra tarea');await user.click(outside);
  await act(async()=>{pending.resolve(fresh);await pending.promise;});await screen.findByRole('button',{name:'Retirar del agente'});runFrames();
  expect(outside).toHaveFocus();expect(mocks.fetch.mock.calls.map(call=>call[1].method)).toEqual(['GET','PUT','GET']);
 });
 it('retires a completed confirmation before a new review returns keyboard focus to its own trigger',async()=>{
  const user=userEvent.setup();render(view());await screen.findByText(node().text);
  await user.click(screen.getByRole('button',{name:'Habilitar en el agente'}));
  const fresh=workspace({revision:'c'.repeat(64),visibility:'public'});mocks.fetch.mockResolvedValueOnce(fresh).mockResolvedValueOnce(fresh);
  await user.click(screen.getByRole('button',{name:'Confirmar cambio'}));
  const trigger=await screen.findByRole('button',{name:'Retirar del agente'});await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  await user.click(trigger);const cancel=await screen.findByRole('button',{name:'Cancelar'});expect(cancel).toHaveFocus();
  await user.keyboard('{Enter}');await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  await waitFor(()=>expect(trigger).toHaveFocus());runFrames();expect(trigger).toHaveFocus();
  expect(mocks.fetch.mock.calls.map(call=>call[1].method)).toEqual(['GET','PUT','GET']);
 });
});
