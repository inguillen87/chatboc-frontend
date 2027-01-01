import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, MoreHorizontal, ArrowUpRight, BookOpen, Download, Handshake, LogIn, Palette, RefreshCw, Settings2, Users, MessageSquare, Power, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { Tenant } from '@/types/superAdmin';
import { exportOrganizationsCsv } from './exportOrganizations';
import { OrganizationCommercialWorkspace } from './OrganizationCommercialWorkspace';
import { OrganizationPresenceDialog } from './OrganizationPresenceDialog';
import { useAncho } from '@/hooks/useAncho';
import { cn } from '@/lib/utils';
import { organizationTypeLabel } from '@/utils/organizationTypeLabel';

export { organizationTypeLabel } from '@/utils/organizationTypeLabel';
const normalizeSearch = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');

interface Props {
  tenants: Tenant[];
  total: number | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore: () => void;
  onProfile: (slug: string) => void;
  onEdit: (tenant: Tenant, tab?: 'general' | 'users' | 'integrations') => void;
  onImpersonate: (tenant: Tenant) => void;
  onToggleStatus: (tenant: Tenant) => void;
  onPurge: (tenant: Tenant) => void;
  onKnowledge?: (tenant: Tenant) => void;
  onInstitutionProfile?: (tenant: Tenant) => void;
  /** What another screen asked to see: the label of a kind of organization, a plan or a state. */
  inicial?: { rubro?: string | null; plan?: string | null; estado?: string | null };
  /** The organization whose sheet is open, and the sheet itself, beside the list. */
  elegida?: string;
  ficha?: React.ReactNode;
}

/** A kind is its technical type, unless the line shows it as something else (a school on the business engine). */
const claveRubro = (tenant: Tenant): string => {
  const rotulo = organizationTypeLabel(tenant.tipo, tenant);
  return rotulo === organizationTypeLabel(tenant.tipo) ? tenant.tipo : `rubro:${rotulo}`;
};

export function OrganizationDirectory({ tenants, total, loading, error, onRefresh, onLoadMore, onProfile, onEdit, onImpersonate, onToggleStatus, onPurge, onKnowledge, onInstitutionProfile, inicial, elegida, ficha }: Props) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState(inicial?.estado === 'active' || inicial?.estado === 'inactive' ? inicial.estado : 'all');
  const [plan, setPlan] = useState(inicial?.plan || 'all');
  const pedido = useRef(inicial?.rubro || '');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [commercialTenant, setCommercialTenant] = useState<Tenant | null>(null);
  const commercialTrigger = useRef<HTMLElement | null>(null);
  const [presence, setPresence] = useState<{id:number;slug:string}|null>(null);
  const presenceTrigger = useRef<HTMLElement|null>(null);
  const presenceTenant = !loading && !error && presence ? tenants.find(item=>item.id===presence.id && item.slug===presence.slug) : null;
  useEffect(()=>{if(presence && !presenceTenant)setPresence(null);},[presence,presenceTenant]);
  const types = [...new Map(tenants.filter((tenant) => tenant.tipo).map((tenant) => [claveRubro(tenant), organizationTypeLabel(tenant.tipo, tenant)])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  useEffect(() => {
    if (!pedido.current || !tenants.length) return;
    const encontrado = tenants.find((tenant) => tenant.tipo && organizationTypeLabel(tenant.tipo, tenant) === pedido.current);
    pedido.current = '';
    if (encontrado) setType(claveRubro(encontrado));
  }, [tenants]);
  const plans = [...new Set(tenants.map((tenant) => tenant.plan).filter(Boolean))].sort();
  const filtered = useMemo(() => tenants.filter((tenant) => {
    const matches = normalizeSearch(`${tenant.nombre} ${tenant.slug} ${tenant.owner_email || ''}`).includes(normalizeSearch(query.trim()));
    return matches && (type === 'all' || (tenant.tipo && claveRubro(tenant) === type)) && (plan === 'all' || tenant.plan?.toLowerCase() === plan.toLowerCase())
      && (status === 'all' || (status === 'active' ? tenant.is_active === true : tenant.is_active === false));
  }), [tenants, query, type, plan, status]);
  const hasFilters = Boolean(query || type !== 'all' || status !== 'all' || plan !== 'all');
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const firstRow = (currentPage - 1) * pageSize;
  const pageRows = filtered.slice(firstRow, firstRow + pageSize);
  // Clamp immediately for a shrinking result set; do not resurrect an old page
  // if a subsequent refresh increases the list again.
  useEffect(() => { setPage((value) => Math.min(value, pageCount)); }, [pageCount]);

  const nombreDe = (tenant: Tenant) => tenant.nombre || tenant.slug;
  const atajo = 'flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-[background-color,color,transform] hover:scale-110 hover:bg-primary/10 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary disabled:opacity-50 motion-reduce:transform-none';
  const conFicha = Boolean(ficha);
  const corto = !useAncho();
  return <div className={cn('grid gap-3', conFicha && 'lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start')}>
    <section className={cn('platform-panel', conFicha && 'hidden lg:block')} aria-labelledby="organization-directory-title">
    <div className="flex items-center justify-between gap-2 px-4 pt-3">
      <div><h2 id="organization-directory-title">Organizaciones</h2>
        <p className="text-sm text-muted-foreground" aria-live="polite">{loading ? 'Trayendo las organizaciones…' : error ? 'Directorio no disponible' : filtered.length === total && tenants.length === total ? `${total} ${total === 1 ? 'organización' : 'organizaciones'}` : `${filtered.length} ${filtered.length === 1 ? 'resultado' : 'resultados'} · ${tenants.length} ${tenants.length === 1 ? 'organización cargada' : 'organizaciones cargadas'}${total === null ? ' · total no disponible' : ` de ${total}`}`}</p></div>
      <div className="flex shrink-0 gap-2"><Button variant="outline" className="min-h-11" aria-label="Exportar CSV" title="Baja todo lo filtrado, aunque estén en otra página" onClick={() => exportOrganizationsCsv(filtered)} disabled={loading || Boolean(error) || !filtered.length}><Download aria-hidden="true" className="h-4 w-4 sm:mr-1.5" /><span className="hidden sm:inline">Exportar CSV</span></Button><Button variant="outline" size="icon" className="group h-11 w-11" aria-label="Actualizar directorio" onClick={onRefresh} disabled={loading}><RefreshCw aria-hidden="true" className={cn('h-4 w-4 transition-transform group-hover:rotate-45 motion-reduce:transform-none', loading && 'animate-spin motion-reduce:animate-none')} /></Button></div>
    </div>
    <div className={cn('platform-directory-filters', conFicha && 'is-narrow')}>
      <label className="platform-search"><span className="sr-only">Buscar organizaciones</span><Search aria-hidden="true" size={17} /><Input className="h-11 bg-background font-normal" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Nombre, identificador o correo" /></label>
      <label><span className="sr-only">Tipo</span><select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }}><option value="all">{corto ? 'Tipo' : 'Todos los tipos'}</option>{types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label><span className="sr-only">Plan</span><select value={plan} onChange={(event) => { setPlan(event.target.value); setPage(1); }}><option value="all">{corto ? 'Plan' : 'Todos los planes'}</option>{plans.map((value) => <option key={value} value={value}>{value.charAt(0).toUpperCase() + value.slice(1)}</option>)}</select></label>
      <label><span className="sr-only">Estado</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="all">{corto ? 'Estado' : 'Todos los estados'}</option><option value="active">Activas</option><option value="inactive">Inactivas</option></select></label>
      {hasFilters && <Button type="button" variant="ghost" className="min-h-11 self-end" onClick={() => { setQuery(''); setType('all'); setPlan('all'); setStatus('all'); setPage(1); }}>Limpiar filtros</Button>}
    </div>
    {error ? <div role="alert" className="platform-empty">{error}<Button variant="outline" onClick={onRefresh}>Reintentar</Button></div>
      : !loading && !filtered.length ? <div className="platform-empty">{hasFilters ? 'No hay coincidencias con estos filtros.' : 'No hay organizaciones en este listado.'}</div>
        : <div className={cn('platform-directory-table', conFicha && 'is-narrow')}><table>
          <thead><tr><th>Organización</th><th>Plan</th><th>Estado</th><th className="platform-wide">Responsable</th><th><span className="sr-only">Acciones</span></th></tr></thead>
          <tbody>{pageRows.map((tenant) => <tr key={tenant.id} className={cn(tenant.slug === elegida && 'is-open')}>
            <td><button type="button" id={`org-${tenant.slug}`} aria-current={tenant.slug === elegida ? 'true' : undefined} className="platform-organization-name" onClick={() => onProfile(tenant.slug)}>{nombreDe(tenant)}</button><span className="platform-row-detail">{organizationTypeLabel(tenant.tipo, tenant)} · {tenant.slug}<span className="platform-phone-only"> · {tenant.plan || 'Sin plan'}</span></span></td>
            <td data-label="Plan"><span className="platform-plan">{tenant.plan ? tenant.plan.charAt(0).toUpperCase() + tenant.plan.slice(1) : 'Sin dato'}</span></td>
            <td data-label="Estado"><span className={`platform-status ${tenant.is_active === true ? 'is-active' : tenant.is_active === false ? 'is-inactive' : ''}`}>{tenant.is_active === true ? 'Activa' : tenant.is_active === false ? 'Inactiva' : 'Sin dato'}</span></td>
            <td data-label="Responsable" className="platform-owner-email platform-wide">{tenant.owner_email || 'Sin correo disponible'}</td>
            <td className="platform-row-actions"><div className="flex items-center justify-end">
              <span className="platform-wide contents">
                <button type="button" className={atajo} title="Seguimiento comercial" disabled={loading || !tenant.slug} aria-label={`Abrir CRM de ${nombreDe(tenant)}`} onClick={(event) => { commercialTrigger.current = event.currentTarget; setCommercialTenant(tenant); }}><Handshake aria-hidden="true" className="h-[1.15rem] w-[1.15rem]" /></button>
                <button type="button" className={atajo} title="Marca y direcciones web" disabled={loading || !tenant.slug} aria-label={`Marca y URLs de ${nombreDe(tenant)}`} onClick={(event) => { presenceTrigger.current = event.currentTarget; setPresence({ id: tenant.id, slug: tenant.slug }); }}><Palette aria-hidden="true" className="h-[1.15rem] w-[1.15rem]" /></button>
                {onInstitutionProfile && tenant.is_active === true && <button type="button" className={atajo} title="Datos institucionales" disabled={loading || !tenant.slug} aria-label={`Datos institucionales de ${nombreDe(tenant)}`} onClick={() => onInstitutionProfile(tenant)}><Settings2 aria-hidden="true" className="h-[1.15rem] w-[1.15rem]" /></button>}
                {onKnowledge && tenant.is_active === true && <button type="button" className={atajo} title="Fuentes de conocimiento" disabled={loading || !tenant.slug} aria-label={`Fuentes de conocimiento de ${nombreDe(tenant)}`} onClick={() => onKnowledge(tenant)}><BookOpen aria-hidden="true" className="h-[1.15rem] w-[1.15rem]" /></button>}
              </span>
              <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Acciones de ${nombreDe(tenant)}`}><MoreHorizontal size={19} /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => onProfile(tenant.slug)}><ArrowUpRight className="mr-2 h-4 w-4" />Ver organización</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => { commercialTrigger.current = document.getElementById(`org-${tenant.slug}`); setCommercialTenant(tenant); }}><Handshake className="mr-2 h-4 w-4" />Seguimiento comercial</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => { presenceTrigger.current = document.getElementById(`org-${tenant.slug}`); setPresence({ id: tenant.id, slug: tenant.slug }); }}><Palette className="mr-2 h-4 w-4" />Marca y direcciones web</DropdownMenuItem>
                {onInstitutionProfile && <DropdownMenuItem disabled={tenant.is_active !== true}
                  onSelect={() => onInstitutionProfile(tenant)}><Settings2 className="mr-2 h-4 w-4" />Editar datos institucionales</DropdownMenuItem>}
                {onKnowledge && <DropdownMenuItem disabled={tenant.is_active !== true} onSelect={() => onKnowledge(tenant)}><BookOpen className="mr-2 h-4 w-4" />Fuentes de conocimiento</DropdownMenuItem>}
                <DropdownMenuItem onSelect={() => onEdit(tenant, 'general')}><Settings2 className="mr-2 h-4 w-4" />Administrar plan y estado</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onEdit(tenant, 'users')}><Users className="mr-2 h-4 w-4" />Administrar acceso</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onEdit(tenant, 'integrations')}><MessageSquare className="mr-2 h-4 w-4" />Configurar WhatsApp</DropdownMenuItem>
                <DropdownMenuItem disabled={!tenant.is_active} onSelect={() => onImpersonate(tenant)}><LogIn className="mr-2 h-4 w-4" />Acceder como administrador</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => onToggleStatus(tenant)}><Power className="mr-2 h-4 w-4" />{tenant.is_active ? 'Desactivar organización' : 'Activar organización'}</DropdownMenuItem>
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => onPurge(tenant)}><Trash2 className="mr-2 h-4 w-4" />Eliminar definitivamente</DropdownMenuItem>
              </DropdownMenuContent></DropdownMenu></div></td>
          </tr>)}</tbody>
        </table></div>}
    {!loading && !error && filtered.length > 0 && <nav className="platform-directory-pagination" aria-label="Páginas del directorio">
      <label><span>Por página</span><select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>{[8, 16, 32].map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
      <span role="status">Mostrando {firstRow + 1}–{firstRow + pageRows.length} de {filtered.length}</span>
      <div className="platform-directory-page-actions">
        <Button type="button" variant="outline" aria-label="Página anterior" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Anterior</Button>
        <span>{currentPage} de {pageCount}</span>
        <Button type="button" variant="outline" aria-label="Página siguiente" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Siguiente</Button>
      </div>
    </nav>}
    {total !== null && tenants.length < total && !error && <div className="platform-load-more"><p className="mb-2 text-sm text-muted-foreground">La búsqueda y los filtros se aplican a las organizaciones cargadas.</p><Button variant="outline" disabled={loading} onClick={onLoadMore}>Cargar más organizaciones</Button></div>}
    </section>
    {ficha}
    {presenceTenant && <OrganizationPresenceDialog identity={{id:presenceTenant.id,slug:presenceTenant.slug}} returnFocus={presenceTrigger.current}
      onClose={()=>setPresence(null)} onEdit={()=>onEdit(presenceTenant,'general')} onAccess={()=>onEdit(presenceTenant,'users')}/>}
    {commercialTenant && <OrganizationCommercialWorkspace tenant={commercialTenant} returnFocus={commercialTrigger.current} onClose={() => setCommercialTenant(null)} />}
  </div>;
}
