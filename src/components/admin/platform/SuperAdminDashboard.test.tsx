import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SuperAdminDashboard from '@/pages/admin/SuperAdminDashboard';

const mocks = vi.hoisted(() => ({ list: vi.fn(), inventory: vi.fn(), executive: vi.fn(), command: vi.fn(), crm: vi.fn(), profile: vi.fn(), purge: vi.fn(), update: vi.fn(), impersonate:vi.fn(), listeners: new Map<string, () => void>(), profileVerified: true, knowledgeGranted: true }));
vi.mock('@/utils/completeNativeImpersonation',()=>({completeNativeImpersonation:mocks.impersonate,impersonationErrorMessage:()=> 'Acceso no verificable'}));
vi.mock('react-router-dom', async () => await vi.importActual('react-router-dom'));
vi.mock('@/hooks/useRequireRole', () => ({ default: vi.fn() }));
vi.mock('@/hooks/useUser', () => ({ useUser: () => ({ user: { id: 99, rol: 'super_admin' }, organizationProfileVerified: mocks.profileVerified, hasVerifiedSession: true }) }));
vi.mock('@/context/CapabilitiesContext', () => ({ useCapabilities: () => ({ hasCapability: (capability: string) => capability === 'knowledge.read' && mocks.knowledgeGranted }) }));
vi.mock('@/api/client', () => ({ apiClient: { superAdminListTenants: mocks.list, superAdminListWhatsappNumbers: mocks.inventory, superAdminPurgeTenant: mocks.purge, superAdminUpdateTenant: mocks.update } }));
vi.mock('@/api/v2/saas', () => ({ getSuperadminExecutiveSummaryV2: mocks.executive, getSuperadminCommandCenterV2: mocks.command }));
vi.mock('@/utils/api', () => ({ apiFetch: mocks.crm }));
vi.mock('@/services/enterpriseService', () => ({ enterpriseService: { getTenantProfile360: mocks.profile } }));
vi.mock('@/context/SocketContext', () => ({ useSocket: () => ({ isConnected: false, socket: { on: (event: string, callback: () => void) => mocks.listeners.set(event, callback), off: (event: string) => mocks.listeners.delete(event) } }) }));
vi.mock('@/components/admin/TenantModal', () => ({ TenantModal: ({ isOpen, tenantToEdit, onInstitutionProfile }: { isOpen: boolean; tenantToEdit?: typeof tenants[number]; onInstitutionProfile?: (tenant: typeof tenants[number]) => void }) => isOpen ? <div role="dialog">Formulario de organización{tenantToEdit && onInstitutionProfile && <button onClick={() => onInstitutionProfile(tenantToEdit)}>Editar datos institucionales</button>}</div> : null }));
vi.mock('@/components/admin/WhatsappInventoryPanel', () => ({ WhatsappInventoryPanel: () => <div>Inventario existente</div> }));
vi.mock('@/components/admin/SuperadminLeadsPipeline', () => ({ default: ({ inicio }: { inicio?: { nodo: React.ReactNode } }) => <div>Pipeline existente{inicio?.nodo}</div> }));
vi.mock('@/components/admin/ProductionSmokeReport', () => ({ default: () => <div>Comprobaciones existentes</div> }));
vi.mock('@/components/admin/brand/BrandIdentityPanel', () => ({ default: ({ slug }: { slug: string }) => <div>Marca de {slug}</div> }));
vi.mock('recharts', () => ({ ResponsiveContainer: () => <div aria-hidden="true" />, PieChart: () => null, Pie: () => null, Cell: () => null, BarChart: () => null, Bar: () => null, XAxis: () => null, YAxis: () => null, Tooltip: () => null }));

const tenants = [
  { id: 1, nombre: 'Municipio Río', slug: 'rio', tipo: 'municipio', plan: 'enterprise', is_active: true, status: 'active' },
  { id: 2, nombre: 'Colegio Norte', slug: 'norte', tipo: 'colegio', plan: 'standard', is_active: true, status: 'active' },
];
const locationProbe = () => { const location = useLocation(); return <output data-testid="location">{location.pathname}{location.search}</output>; };
function mount(entry = '/superadmin') { const Probe = locationProbe; return render(<MemoryRouter initialEntries={[entry]}><SuperAdminDashboard /><Probe /></MemoryRouter>); }
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((res) => { resolve = res; }); return { promise, resolve }; }
beforeEach(() => {
  vi.clearAllMocks(); mocks.listeners.clear();
  mocks.profileVerified = true;mocks.knowledgeGranted = true;
  mocks.impersonate.mockReset();
  mocks.list.mockResolvedValue({ tenants, total: 102 });
  mocks.inventory.mockResolvedValue({ numbers: [] });
  mocks.executive.mockResolvedValue({}); mocks.command.mockResolvedValue({});
  mocks.crm.mockResolvedValue({ items: [{ contact_id: '1', name: 'Contacto QA', summary: 'Consulta general. Entro por widget (web_widget): __INIT__', tenant: { nombre: 'Río', slug: 'rio' } }], summary: {} });
  mocks.profile.mockImplementation((slug: string) => Promise.resolve({ tenant: { slug, nombre: `Ficha ${slug}` }, meta: { last_updated_at: '2026-09-23T12:00:00Z' } }));
});

describe('SuperAdminDashboard workspace', () => {
  it('finds an existing platform section without inventing organization navigation', async () => {
    mount('/superadmin?section=overview');
    await screen.findByRole('heading', { name: 'Operación de la plataforma' });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar módulo' }));
    const dialog = screen.getByRole('dialog', { name: 'Buscar módulo' });
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'canales' } });
    expect(within(dialog).queryByRole('button', { name: /Organizaciones/ })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /Canales/ }));
    expect(screen.getByTestId('location')).toHaveTextContent('/superadmin?section=channels');
    expect(screen.getByTestId('location')).not.toHaveTextContent('tenant_slug');
    expect(screen.queryByRole('dialog', { name: 'Buscar módulo' })).not.toBeInTheDocument();
  });
  it('takes the plan modal institutional action to the selected tenant revisioned profile rather than the actor home', async () => {
    mount('/superadmin?section=organizations');
    const row = (await screen.findByRole('button', { name: 'Colegio Norte' })).closest('tr')!;
    fireEvent.keyDown(within(row).getByRole('button', { name: 'Acciones de Colegio Norte' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Administrar plan y estado' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Editar datos institucionales' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/perfil?section=general&tenant_slug=norte');
    expect(mocks.impersonate).not.toHaveBeenCalled();
  });
  it('replaces the current tab only after the impersonation handoff verifies',async()=>{
    const pending=deferred<{destination:string}>();mocks.impersonate.mockReturnValue(pending.promise);
    const open=vi.spyOn(window,'open');mount('/superadmin?section=organizations');
    const row=(await screen.findByRole('button',{name:'Municipio Río'})).closest('tr')!;
    fireEvent.keyDown(within(row).getByRole('button',{name:'Acciones de Municipio Río'}),{key:'Enter'});
    fireEvent.click(await screen.findByRole('menuitem',{name:'Acceder como administrador'}));
    expect(mocks.impersonate).toHaveBeenCalledWith('rio',expect.any(Function));expect(screen.getByTestId('location')).toHaveTextContent('/superadmin');expect(open).not.toHaveBeenCalled();
    await act(async()=>{pending.resolve({destination:'/t/rio/perfil'});await pending.promise;});
    expect(screen.getByTestId('location')).toHaveTextContent('/t/rio/perfil');expect(open).not.toHaveBeenCalled();open.mockRestore();
  });
  it('opens the selected directory organization knowledge using the existing SuperAdmin session', async () => {
    mount('/superadmin?section=organizations');
    fireEvent.click(await screen.findByRole('button', { name: 'Fuentes de conocimiento de Municipio Río' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/knowledge?tenant_slug=rio');
    expect(mocks.profile).not.toHaveBeenCalled();
  });
  it.each([{ verified: false, grant: true }, { verified: true, grant: false }])('hides directory knowledge actions without a verified backend grant: %j', async ({ verified, grant }) => {
    mocks.profileVerified = verified;mocks.knowledgeGranted = grant;
    mount('/superadmin?section=organizations');
    await screen.findByRole('button', { name: 'Municipio Río' });
    expect(screen.queryByRole('button', { name: /Fuentes de conocimiento/ })).not.toBeInTheDocument();
  });
  it('deep links sections, preserves existing work and opens creation without an automatic profile request', async () => {
    mount('/superadmin?section=organizations');
    expect(await screen.findByRole('button', { name: 'Municipio Río' })).toBeInTheDocument();
    expect(mocks.profile).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: 'CRM' }));
    expect(await screen.findByRole('heading', { name: 'Contacto QA' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('section=crm');
    expect(screen.getByText('Conversación iniciada; sin motivo registrado.')).toBeInTheDocument();
    expect(screen.queryByText('__INIT__')).not.toBeInTheDocument();
    expect(screen.getByText('Pipeline existente')).toBeInTheDocument();
    expect(screen.getByText(/Actualización en vivo desconectada/)).toBeInTheDocument();
    expect(mocks.crm).toHaveBeenCalledWith('/api/admin/crm/leads?limit=8', {
      omitTenant: true, omitEntityToken: true, omitChatSessionId: true, isWidgetRequest: false,
      singleAttempt: true, allowStartupRecovery: true,
    });
    await waitFor(() => expect(screen.getByRole('region', { name: 'Agenda de próximos contactos' })).toBeVisible());
    await waitFor(() => expect(mocks.crm).toHaveBeenCalledWith('/api/admin/crm/leads?limit=100', {
      omitTenant: true, persistTenantSlug: false, omitEntityToken: true, omitChatSessionId: true, isWidgetRequest: false,
      singleAttempt: true, allowStartupRecovery: true,
    }));
    fireEvent.click(screen.getByRole('link', { name: 'Canales' }));
    expect(screen.getByText('Inventario existente')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Nueva organización' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Formulario de organización');
  });
  it('does not invent zeros when platform services fail', async () => {
    mocks.list.mockRejectedValue(new Error('offline')); mocks.crm.mockRejectedValue(new Error('offline')); mocks.executive.mockRejectedValue(new Error('offline')); mocks.command.mockRejectedValue(new Error('offline'));
    mount();
    await waitFor(() => expect(screen.getAllByText('No disponible')).toHaveLength(4));
    expect(screen.queryByText('0')).not.toBeInTheDocument();
    expect(screen.getAllByText('Distribución no disponible.')).toHaveLength(2);
  });
  it('recovers unavailable overview services after an explicit refresh and prevents duplicate refreshes', async () => {
    mocks.list.mockRejectedValueOnce(new Error('503'));
    mocks.crm.mockRejectedValueOnce(new Error('503'));
    mocks.executive.mockRejectedValueOnce(new Error('503'));
    mocks.command.mockRejectedValueOnce(new Error('503'));
    mount();
    await waitFor(() => expect(screen.getAllByText('No disponible')).toHaveLength(4));
    const directory = deferred<any>();
    mocks.list.mockReturnValueOnce(directory.promise);
    mocks.executive.mockResolvedValueOnce({ contract_version: 'superadmin.executive_summary.v1', summary: { tenants: 2 }, tenant_health: { items: [
      { tenant: { slug: 'rio', nombre: 'Municipio Río' }, health: { score: 60 } },
    ] } });
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar resumen' }));
    expect(screen.getByRole('button', { name: 'Actualizar resumen' })).toBeDisabled();
    await act(async () => { directory.resolve({ tenants, total: 2 }); await directory.promise; });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actualizar resumen' })).toBeEnabled());
    const metric = (label: string) => within(screen.getByText(label, { selector: '.platform-metric-label span' }).closest('article')!);
    expect(metric('Organizaciones').getByText('2')).toBeInTheDocument();
    expect(metric('Organizaciones activas').getByText('2')).toBeInTheDocument();
    expect(metric('Contactos CRM recientes').getByText('1')).toBeInTheDocument();
    expect(metric('Índice operativo').getByText('60')).toBeInTheDocument();
    expect(mocks.list).toHaveBeenCalledTimes(2); expect(mocks.crm.mock.calls.filter(([path]) => String(path).includes('/crm/'))).toHaveLength(2); // the tab's count of contact requests is another read
    expect(mocks.executive).toHaveBeenCalledTimes(2); expect(mocks.command).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Distribución no disponible.')).not.toBeInTheDocument();
  });
  it('appends another directory page and displays the actual loaded coverage', async () => {
    mocks.list.mockResolvedValueOnce({ tenants: [tenants[0]], total: 2 }).mockResolvedValueOnce({ tenants: [tenants[1]], total: 2 });
    mount('/superadmin?section=organizations');
    fireEvent.click(await screen.findByRole('button', { name: 'Cargar más organizaciones' }));
    await waitFor(() => expect(screen.getByText('2 organizaciones')).toBeInTheDocument());
    expect(mocks.list).toHaveBeenNthCalledWith(2, 2, 100);
    expect(screen.queryByRole('button', { name: 'Cargar más organizaciones' })).not.toBeInTheDocument();
  });
  it('discards a late profile after selecting a different organization', async () => {
    const first = deferred<any>(); mocks.profile.mockImplementation((slug: string) => slug === 'rio' ? first.promise : Promise.resolve({ tenant: { slug: 'norte', nombre: 'Ficha Norte' } }));
    mount('/superadmin?section=organizations');
    fireEvent.click(await screen.findByRole('button', { name: 'Municipio Río' }));
    await waitFor(() => expect(mocks.profile).toHaveBeenCalledWith('rio', { since_days: 30 }));
    fireEvent.click(screen.getByRole('button', { name: 'Colegio Norte' }));
    expect(await screen.findByRole('heading', { name: 'Ficha Norte' })).toBeInTheDocument();
    await act(async () => { first.resolve({ tenant: { slug: 'rio', nombre: 'Ficha anterior' } }); await first.promise; });
    expect(screen.queryByText('Ficha anterior')).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('organization=norte');
  });
  it('opens institutional data with the chosen tenant while retaining the SuperAdmin session', async () => {
    mount('/superadmin?section=organizations');
    fireEvent.click(await screen.findByRole('button', { name: 'Municipio Río' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Editar datos institucionales' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/perfil?section=general&tenant_slug=rio');
    expect(mocks.impersonate).not.toHaveBeenCalled();
  });
  it('keeps the newest CRM refresh when event responses arrive out of order', async () => {
    mount('/superadmin?section=crm');
    await screen.findByRole('heading', { name: 'Contacto QA' });
    const older = deferred<any>(); const newer = deferred<any>();
    mocks.crm.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    act(() => { mocks.listeners.get('crm.contact.updated')?.(); mocks.listeners.get('crm.contact.updated')?.(); });
    await act(async () => { newer.resolve({ items: [{ contact_id: 'b', name: 'Contacto actualizado' }] }); await newer.promise; });
    expect(await screen.findByText('Contacto actualizado')).toBeInTheDocument();
    await act(async () => { older.resolve({ items: [{ contact_id: 'a', name: 'Contacto anterior' }] }); await older.promise; });
    expect(screen.queryByText('Contacto anterior')).not.toBeInTheDocument();
    expect(screen.getByText('Contacto actualizado')).toBeInTheDocument();
  });
  it('asks before switching an organization off, naming it, and switches one on right away', async () => {
    mocks.list.mockResolvedValue({ tenants: [tenants[0], { ...tenants[1], is_active: false, status: 'inactive' }], total: 2 });
    mocks.update.mockResolvedValue({});
    mount('/superadmin?section=organizations');
    await screen.findByRole('button', { name: 'Municipio Río' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Acciones de Municipio Río' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Desactivar organización' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Desactivar Municipio Río' });
    expect(mocks.update).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Desactivar' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith('rio', { is_active: false }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    fireEvent.keyDown(screen.getByRole('button', { name: 'Acciones de Colegio Norte' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Activar organización' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith('norte', { is_active: true }));
  });
  it('names the organization that is about to be deleted', async () => {
    mount('/superadmin?section=organizations');
    await screen.findByRole('button', { name: 'Municipio Río' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Acciones de Municipio Río' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Eliminar definitivamente' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Eliminar Municipio Río' });
    expect(within(dialog).getByRole('button', { name: 'Eliminar' })).toBeDisabled();
    expect(mocks.purge).not.toHaveBeenCalled();
  });
  it('leads from each figure of the overview to the organizations it counts', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Ver las activas' }));
    expect(screen.getByTestId('location')).toHaveTextContent('section=organizations');
    expect(screen.getByTestId('location')).toHaveTextContent('estado=active');
    expect(screen.getByLabelText('Estado')).toHaveValue('active');
    fireEvent.click(screen.getByRole('link', { name: 'Resumen' }));
    expect(screen.getByTestId('location')).not.toHaveTextContent('estado=');
  });
  it('opens the brand form in a view of its own and comes back to the sheet', async () => {
    mount('/superadmin?section=organizations&organization=norte');
    fireEvent.click(await screen.findByRole('button', { name: 'Identidad de marca' }));
    expect(screen.getByText('Marca de norte')).toBeInTheDocument();
    expect(screen.queryByTestId('platform-organization-profile')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Volver a/ }));
    expect(screen.getByTestId('platform-organization-profile')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar ficha' }));
    expect(screen.queryByTestId('platform-organization-profile')).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).not.toHaveTextContent('organization=');
  });
});
