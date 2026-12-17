import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import NumerosWhatsapp from './NumerosWhatsapp';

const panel = vi.fn();
vi.mock('./comunidadesApi', () => ({ panel: (...args: unknown[]) => panel(...args), mensaje: () => 'No se pudo.' }));

const vista = (asignada: boolean) => ({
  numeros: [{ id: 7, telefono: '+54 9 11 0000-0001', nombre: 'GESINT Mirador', estado: 'active', calidad: null, conectado: true,
    comunidad_id: asignada ? 1 : null, comunidad: asignada ? 'Edificio Mirador (demo)' : null, tipo: asignada ? 'consorcio' : null, vecinos: asignada ? 12 : null }],
  sin_numero: asignada ? [{ id: 2, nombre: 'Barrio Los Ceibos (demo)', tipo: 'barrio_cerrado', vecinos: 4 }]
    : [{ id: 1, nombre: 'Edificio Mirador (demo)', tipo: 'consorcio', vecinos: 12 }, { id: 2, nombre: 'Barrio Los Ceibos (demo)', tipo: 'barrio_cerrado', vecinos: 4 }],
  resumen: { numeros: 1, con_comunidad: asignada ? 1 : 0, comunidades: 2, sin_numero: asignada ? 1 : 2 },
});

describe('un número de WhatsApp por comunidad', () => {
  beforeEach(() => panel.mockReset());

  it('muestra cada número con su comunidad y lo asigna con una elección', async () => {
    panel.mockResolvedValueOnce(vista(false)).mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce(vista(true));
    render(<NumerosWhatsapp />);
    const selector = await screen.findByLabelText('Responde por');
    expect(selector).toHaveValue('toda');
    expect(screen.getByText('Atiende a los vecinos de todas las comunidades.')).toBeInTheDocument();
    fireEvent.change(selector, { target: { value: '1' } });
    await waitFor(() => expect(panel).toHaveBeenCalledWith('/api/v1/comunidades/whatsapp/numeros/7', { method: 'POST', body: { comunidad_id: 1 } }));
    expect(await screen.findByText('12 vecinos pueden escribirle con su número ya registrado.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('ahora responde por Edificio Mirador (demo)');
    expect(screen.getByText('Comunidades sin número propio')).toBeInTheDocument();
    // The poster for the lobby: the QR opens this community's own number.
    fireEvent.click(screen.getByRole('button', { name: 'Cartel con QR para los vecinos' }));
    expect(screen.getByRole('dialog', { name: 'Cartel para los vecinos' })).toHaveTextContent('Edificio Mirador (demo)');
    expect(await screen.findByRole('img', { name: 'Código QR para escribir por WhatsApp' })).toBeInTheDocument();
    expect(screen.getByText('https://wa.me/5491100000001?text=Hola')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sin números, explica los tres pasos', async () => {
    panel.mockResolvedValueOnce({ numeros: [], sin_numero: [], resumen: { numeros: 0, con_comunidad: 0, comunidades: 0, sin_numero: 0 } });
    render(<NumerosWhatsapp />);
    expect(await screen.findByText('Todavía no hay números conectados')).toBeInTheDocument();
    expect(screen.getByText('Elegí su comunidad')).toBeInTheDocument();
  });
});
