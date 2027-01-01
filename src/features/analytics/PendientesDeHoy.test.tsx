import { MemoryRouter } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { hrefDePendiente, juntarPendientes, PendientesDeHoy } from './PendientesDeHoy';

afterEach(cleanup);

const acciones = [
  { id: 'assign', reason_code: 'tickets_unassigned', title: 'Asignar los casos sin responsable', description: '12 casos sin nadie a cargo.', priority: 'high', action_label: 'Asignar responsables', href: '/perfil?tab=tickets&agent=unassigned' },
  { id: 'team', reason_code: 'employee_coverage_gap', title: 'Completar quién atiende', priority: 'medium', href: '/perfil?tab=empleados' },
];
const alertas = [
  { reason_code: 'tickets_unassigned', severity: 'medium', message: 'Hay casos sin responsable.' },
  { reason_code: 'whatsapp_without_team', severity: 'high', title: 'Falta cargar el equipo', message: 'Entran casos por WhatsApp.', action_label: 'Cargar el equipo', href: '/perfil?tab=empleados' },
];

describe('pendientes de hoy', () => {
  it('says each thing once, the urgent ones first', () => {
    const lista = juntarPendientes(acciones, alertas, 'municipio-demo');
    expect(lista.map((p) => p.motivo)).toEqual(['tickets_unassigned', 'whatsapp_without_team', 'employee_coverage_gap']);
    expect(lista[0]).toMatchObject({ boton: 'Asignar responsables', urgencia: 'alta', href: '/perfil?tab=tickets&agent=unassigned&tenant_slug=municipio-demo' });
  });

  it('never repeats the sentence of an alert that came without a title', () => {
    expect(juntarPendientes([], [{ reason_code: 'x', message: 'Algo pasa.' }], 'demo')[0]).toMatchObject({ titulo: 'Algo pasa.', detalle: undefined, href: undefined });
  });

  it('only opens screens of this organization', () => {
    for (const malo of ['https://otro.sitio/perfil', '//otro.sitio/perfil', '/api/v2/tickets', '/perfil?tenant_slug=otra', '/perfil?tenant=demo&tenant=demo', '/perfil?tenant_id=9', '/perfil\\x', 'javascript:alert(1)', '', null])
      expect(hrefDePendiente(malo, 'demo'), String(malo)).toBeUndefined();
    expect(hrefDePendiente('/perfil?tab=estadisticas&view=mapas', 'demo')).toBe('/perfil?tab=estadisticas&view=mapas&tenant_slug=demo');
  });

  it('gives the first one a button and every other one its own way in', () => {
    const verTodos = vi.fn();
    const muchos = Array.from({ length: 7 }, (_, i) => ({ reason_code: `motivo-${i}`, title: `Tarea ${i}`, priority: 'medium', href: '/pedidos', action_label: `Abrir ${i}` }));
    render(<MemoryRouter><PendientesDeHoy pendientes={juntarPendientes(muchos, [], 'demo')} onVerTodos={verTodos} /></MemoryRouter>);
    const bloque = within(screen.getByRole('region', { name: 'Para resolver hoy' }));
    expect(bloque.getByRole('link', { name: 'Abrir 0' })).toHaveAttribute('href', '/pedidos?tenant_slug=demo');
    expect(bloque.getAllByRole('listitem')).toHaveLength(4);
    fireEvent.click(bloque.getByRole('button', { name: 'Ver los 7' }));
    expect(verTodos).toHaveBeenCalledOnce();
  });

  it('says so when there is nothing to solve', () => {
    render(<MemoryRouter><PendientesDeHoy pendientes={juntarPendientes([{ reason_code: 'all_clear', title: 'Todo al día', priority: 'low' }], [], 'demo')} onVerTodos={() => {}} /></MemoryRouter>);
    expect(screen.getByText(/No hay nada urgente/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
