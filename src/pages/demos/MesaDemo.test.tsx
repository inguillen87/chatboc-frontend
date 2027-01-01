import { Smartphone, Store } from 'lucide-react';
import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MesaDemo from './MesaDemo';

const pantalla = (ancha: boolean) => vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: ancha, addEventListener: vi.fn(), removeEventListener: vi.fn() })));

function Prueba({ extras = true }: { extras?: boolean }) {
  const [pedidos, setPedidos] = useState(0), [avisos, setAvisos] = useState(0);
  return <MesaDemo nombre="Comercio Ejemplo" bajada="Datos de ejemplo." tituloRef={React.createRef()} acciones={null}
    lados={[
      { id: 'cliente', label: 'Tu cliente', titulo: 'Tu cliente pide', icon: Smartphone, novedades: avisos, alLlegar: 'Tu cliente ya se enteró', nodo: <button type="button" onClick={() => setPedidos(pedidos + 1)}>Pedir</button> },
      { id: 'mostrador', label: 'Tu mostrador', titulo: 'Vos lo recibís', icon: Store, novedades: pedidos, alLlegar: 'Mirá cómo te llegó', nodo: <button type="button" onClick={() => setAvisos(avisos + 1)}>Entregar</button> },
    ]}
    extras={extras ? [{ id: 'turnos', label: 'Turnos', icon: Store, nodo: <p>El turnero</p> }] : undefined}
    cierre={{ pregunta: '¿Lo querés?', whatsapp: 'https://wa.me/1', asistente: '/' }} />;
}

describe('the table every public demo shares', () => {
  beforeEach(() => { window.scrollTo = vi.fn(); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('takes turns on a phone and says when the other side has news', () => {
    pantalla(false); render(<Prueba />);
    expect(screen.getByRole('tab', { name: 'Tu cliente' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('button', { name: 'Mirá cómo te llegó' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pedir' }));
    expect(screen.getByRole('tab', { name: /Tu mostrador\s*Nuevo/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mirá cómo te llegó' }));
    expect(screen.getByRole('tab', { name: 'Tu mostrador' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Entregar' }));
    expect(screen.getByRole('button', { name: 'Tu cliente ya se enteró' })).toBeInTheDocument();
  });

  it('shows both sides at once with room, and never points at what is already in view', () => {
    pantalla(true); render(<Prueba />);
    expect(screen.getByRole('tab', { name: 'Los dos lados' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('tab', { name: 'Tu cliente' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pedir' }));
    expect(screen.queryByRole('button', { name: 'Mirá cómo te llegó' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Turnos' }));
    expect(screen.getByText('El turnero')).toBeInTheDocument();
  });

  it('needs no tabs when there is room and nothing else to show', () => {
    pantalla(true); render(<Prueba extras={false} />);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByRole('region', { name: 'Tu cliente pide' })).toBeInTheDocument();
  });
});
