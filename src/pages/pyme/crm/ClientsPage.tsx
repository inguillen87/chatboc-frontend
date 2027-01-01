import React, { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTenant } from '@/context/TenantContext';
import { apiClient } from '@/api/client';
import { Card, CardHeader, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ChevronRight, Loader2, MessageCircle, Phone, RefreshCw, Search, ShoppingBag, Sparkles, Users, type LucideIcon } from 'lucide-react';
import { formatCurrency } from '@/utils/currency';
import { format, formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import {useUser} from '@/hooks/useUser';
import {captureChatbocSessionRevision,isChatbocSessionRevisionCurrent,subscribeChatbocSessionRevision} from '@/utils/chatbocSessionRevision';
import {ApiError,getErrorMessage} from '@/utils/api';
import {ViewState} from '@/components/app-shell/ViewState';
import { contiene } from '@/utils/buscar';

interface Contact {
  id: string;
  name: string;
  phone: string;
  type: 'customer' | 'vecino' | 'lead';
  total_orders: number;
  ltv: number;
  last_interaction: string;
}

/** The server names these fields in more than one way; the screen reads one. */
const normalizar = (raw: any): Contact => ({
  ...raw,
  type: raw.type ?? raw.contact_type ?? raw.tipo,
  last_interaction: raw.last_interaction ?? raw.last_interaction_at ?? raw.last_seen ?? raw.ultima_interaccion ?? '',
});

/** The server sends the hundred most recent people: past that, the list says so instead of looking complete. */
const TOPE_DEL_SERVIDOR = 100;

const TIPOS: Record<string, string> = { customer: 'Cliente', vecino: 'Vecino', neighbor: 'Vecino', lead: 'Interesado', employee: 'Equipo', unknown: 'Contacto' };
const tipoDe = (contact: Contact) => TIPOS[String(contact.type ?? '').toLowerCase()] ?? 'Contacto';
const POR_TANDA = 12;

/** Ready-made lists: who to look after first, without building a search. */
const LISTAS: Array<{ id: string; nombre: string; icono: LucideIcon; entra: (contact: Contact) => boolean }> = [
  { id: 'todos', nombre: 'Todos', icono: Users, entra: () => true },
  { id: 'compraron', nombre: 'Ya compraron', icono: ShoppingBag, entra: (c) => Number(c.total_orders) > 0 },
  { id: 'interesados', nombre: 'Interesados', icono: Sparkles, entra: (c) => tipoDe(c) === 'Interesado' },
  { id: 'recientes', nombre: 'Esta semana', icono: MessageCircle, entra: (c) => Boolean(c.last_interaction) && Date.now() - new Date(c.last_interaction).getTime() < 7 * 86_400_000 },
];

const iniciales = (nombre: string) => nombre.trim().split(/\s+/).slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join('') || '?';
/** «hace 3 horas» says more at a glance than a date; the full date stays in the title. */
const haceCuanto = (fecha: string) => {
  const valor = new Date(fecha);
  return Number.isNaN(valor.getTime()) ? null : { corto: formatDistanceToNow(valor, { addSuffix: true, locale: es }), completo: format(valor, "d 'de' MMMM, HH:mm", { locale: es }) };
};

const ClientsPage = () => {
  const { currentSlug } = useTenant();
  const {user,hasVerifiedSession}=useUser();
  const sessionRevision=useSyncExternalStore(subscribeChatbocSessionRevision,captureChatbocSessionRevision,captureChatbocSessionRevision);
  const canRead=Boolean(currentSlug&&hasVerifiedSession===true&&(user?.id||user?.email));
  const authorityKey=JSON.stringify([currentSlug??null,user?.id??user?.email??null,hasVerifiedSession===true,sessionRevision]);
  const authorityEpoch=useRef({key:authorityKey,epoch:0});
  if(authorityEpoch.current.key!==authorityKey)authorityEpoch.current={key:authorityKey,epoch:authorityEpoch.current.epoch+1};
  const scopeKey=JSON.stringify([authorityKey,authorityEpoch.current.epoch]);
  const scope=useRef({key:scopeKey,generation:0,attempt:0,pending:false});
  if(scope.current.key!==scopeKey)scope.current={key:scopeKey,generation:scope.current.generation+1,attempt:0,pending:false};
  const mounted=useRef(true);
  const navigate = useNavigate();
  const [read,setRead]=useState<{scope:string;items:Contact[];loading:boolean;error:string|null;denied:boolean}|null>(null);
  const currentRead=read?.scope===scopeKey?read:null;
  const contacts=currentRead?.items??[];
  const loading=canRead&&(!currentRead||currentRead.loading);
  const [searchState,setSearchState]=useState<{scope:string;value:string}|null>(null);
  const searchTerm=searchState?.scope===scopeKey?searchState.value:'';
  const setSearchTerm=(value:string)=>setSearchState({scope:scopeKey,value});
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;scope.current.generation++;scope.current.attempt++;scope.current.pending=false;};},[]);

  useEffect(() => {
    if (canRead) {
      loadContacts();
    }
  }, [scopeKey]);

  const loadContacts = async () => {
    if(!canRead||!currentSlug||scope.current.pending)return;
    const generation=scope.current.generation,attempt=++scope.current.attempt;
    const isCurrent=()=>mounted.current&&scope.current.key===scopeKey&&scope.current.generation===generation&&scope.current.attempt===attempt&&isChatbocSessionRevisionCurrent(sessionRevision);
    scope.current.pending=true;
    setRead(previous=>({scope:scopeKey,items:previous?.scope===scopeKey?previous.items:[],loading:true,error:null,denied:false}));
    try {
      const response = await apiClient.adminListContacts(currentSlug);
      if(!isCurrent())return;
      if(!Array.isArray(response?.contacts))throw new Error('La respuesta de contactos no pudo validarse.');
      setRead({scope:scopeKey,items:response.contacts.map(normalizar),loading:false,error:null,denied:false});
    } catch (error) {
      if(!isCurrent())return;
      const denied=error instanceof ApiError&&(error.status===401||error.status===403);
      setRead(previous=>({scope:scopeKey,items:!denied&&previous?.scope===scopeKey?previous.items:[],loading:false,error:getErrorMessage(error,'No pudimos cargar los contactos.'),denied}));
    } finally {
      if(isCurrent())scope.current.pending=false;
    }
  };

  const [lista,setLista]=useState('todos');
  const [cuantos,setCuantos]=useState(POR_TANDA);
  useEffect(()=>setCuantos(POR_TANDA),[searchTerm,lista,scopeKey]);
  const buscado=searchTerm.trim();
  const digitos=buscado.replace(/\D/g,'');
  const buscados=contacts.filter(c=>!buscado||contiene(c.name,buscado)||(digitos.length>0&&(c.phone||'').replace(/\D/g,'').includes(digitos)));
  const filteredContacts=buscados.filter(LISTAS.find(l=>l.id===lista)?.entra??(()=>true));
  const visibles=filteredContacts.slice(0,cuantos);
  const abrir=(contact:Contact)=>{if(canRead&&mounted.current&&scope.current.key===scopeKey&&isChatbocSessionRevisionCurrent(sessionRevision))navigate(`/${currentSlug}/crm/clientes/${encodeURIComponent(contact.id)}`);};

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Clientes y contactos</h1>
          <p className="text-sm text-muted-foreground sm:text-base">Buscá a una persona y escribile en un toque.</p>
        </div>
        <Button onClick={loadContacts} disabled={loading||!canRead} variant="outline" className="group min-h-11 sm:min-h-10">
          <RefreshCw aria-hidden="true" className={`mr-2 h-4 w-4 ${loading?'animate-spin motion-reduce:animate-none':'transition-transform duration-300 group-hover:rotate-90 motion-reduce:transform-none'}`} />
          Recargar
        </Button>
      </div>

      <Card>
        <CardHeader className="space-y-2 p-3 sm:p-5 sm:pb-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" aria-label="Buscar por nombre o teléfono" placeholder="Buscar por nombre o teléfono…" className="h-11 pl-9" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
          </div>
          <div role="group" aria-label="Listas" className="-mx-3 flex gap-2 overflow-x-auto px-3 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-1 [&::-webkit-scrollbar]:hidden">
            {LISTAS.filter((l) => l.id==='todos'||l.id===lista||contacts.some(l.entra)).map(({ id, nombre, icono: Icono, entra }) => (
              <button key={id} type="button" aria-pressed={lista===id} onClick={() => setLista(id)}
                className={`group flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:[outline-offset:-3px] sm:min-h-10 ${lista===id?'border-primary bg-primary text-primary-foreground':'bg-card hover:border-primary/60 hover:bg-primary/5'}`}>
                <Icono aria-hidden="true" className="h-4 w-4 transition-transform group-hover:scale-110 motion-reduce:transform-none" />
                {nombre}
                <span className="text-xs tabular-nums">{buscados.filter(entra).length}</span>
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="p-3 pt-0 sm:p-5 sm:pt-0">
          {currentRead?.error?<div role="alert" className="mb-4"><ViewState status={currentRead.denied?'denied':contacts.length?'stale':'error'} description={currentRead.error} action={<Button onClick={loadContacts} disabled={loading}>Reintentar</Button>}/></div>:null}
          {!canRead ? <ViewState status="denied" title="Necesitás una sesión verificada" description="Iniciá sesión para consultar los contactos de esta organización." /> : loading&&contacts.length===0 ? (
            <div className="flex justify-center p-8" role="status"><Loader2 className="h-8 w-8 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" /><span className="sr-only">Cargando contactos…</span></div>
          ) : (!currentRead?.error||contacts.length>0) ? (
            filteredContacts.length===0 ? (
              <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
                {contacts.length ? 'No se encontraron contactos.' : 'Todavía no hay contactos. Aparecen solos cuando alguien escribe, compra o hace un reclamo.'}
              </p>
            ) : (
              <>
                <ul aria-label="Contactos" className="divide-y rounded-xl border">
                  {visibles.map((contact) => {
                    const nombre=contact.name||'Sin nombre';
                    const cuando=contact.last_interaction?haceCuanto(contact.last_interaction):null;
                    const numero=(contact.phone||'').replace(/\D/g,'');
                    return (
                      <li key={contact.id} className="group relative flex w-full max-w-none items-center gap-3 p-3 transition-colors hover:bg-muted/40">
                        <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{iniciales(nombre)}</span>
                        <div className="min-w-0 flex-1">
                          {/* The whole row opens the person; the two round buttons stay on top of it. */}
                          <button type="button" onClick={() => abrir(contact)} className="block max-w-full truncate text-left font-medium after:absolute after:inset-0 after:content-['']">{nombre}</button>
                          <p className="truncate text-xs text-muted-foreground">
                            {[contact.phone, cuando?.corto].filter(Boolean).join(', ') || 'Sin datos de contacto'}
                          </p>
                        </div>
                        <div className="hidden items-center gap-3 text-sm sm:flex" title={cuando?.completo}>
                          <Badge variant="secondary">{tipoDe(contact)}</Badge>
                          {Number(contact.total_orders)>0 ? <span className="tabular-nums">{contact.total_orders===1?'1 pedido':`${contact.total_orders} pedidos`}, {formatCurrency(contact.ltv)}</span> : null}
                        </div>
                        {numero.length>=8 ? (
                          <div className="relative z-10 flex gap-1">
                            <a href={`https://wa.me/${numero}`} target="_blank" rel="noreferrer" aria-label={`Escribirle a ${nombre} por WhatsApp`} title="WhatsApp" className="flex h-11 w-11 items-center justify-center rounded-full border bg-card text-emerald-700 transition-colors hover:border-emerald-600 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10 sm:h-10 sm:w-10"><MessageCircle className="h-4 w-4" aria-hidden="true" /></a>
                            <a href={`tel:${contact.phone}`} aria-label={`Llamar a ${nombre}`} title="Llamar" className="hidden h-10 w-10 items-center justify-center rounded-full border bg-card transition-colors hover:border-primary/60 hover:bg-primary/5 sm:flex"><Phone className="h-4 w-4" aria-hidden="true" /></a>
                          </div>
                        ) : null}
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
                      </li>
                    );
                  })}
                </ul>
                {contacts.length>=TOPE_DEL_SERVIDOR ? <p className="mt-3 text-xs text-muted-foreground">Ves las {contacts.length} personas con actividad más reciente.</p> : null}
                {filteredContacts.length>visibles.length ? (
                  <Button type="button" variant="outline" className="mt-3 min-h-11 w-full" onClick={() => setCuantos((n) => n+POR_TANDA*2)}>
                    Ver más ({visibles.length} de {filteredContacts.length})
                  </Button>
                ) : null}
              </>
            )
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
};

export default ClientsPage;
