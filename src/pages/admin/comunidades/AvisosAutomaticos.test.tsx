import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const panel = vi.hoisted(() => vi.fn());
vi.mock('./comunidadesApi', () => ({ panel, mensaje: (error: unknown) => String(error) }));

import AvisosAutomaticos from './AvisosAutomaticos';

const cola = {
  resumen: { pendiente: 1, enviado: 2, fallido: 0, vencido: 0 }, sin_numero: ['Edificio Mirador'],
  reglas: [{ evento: 'encomienda_recibida', plantilla: 'com_encomienda_recibida', titulo: 'Llegó un paquete', a: 'unidad' }],
  envios: [{ id: 1, plantilla: 'com_encomienda_recibida', titulo: 'Llegó un paquete', persona: 'Ana Ejemplo', comunidad: 'Edificio Mirador',
    estado: 'pendiente', motivo: 'sin_numero', creado: '2026-12-18T08:00:00+00:00', enviado: null }],
};

describe('AvisosAutomaticos', () => {
  beforeEach(() => panel.mockReset());

  it('says what is waiting, why, and sends on request', async () => {
    panel.mockImplementation((...args: unknown[]) => Promise.resolve(String(args[0]).endsWith('/despachar') ? { enviados: 0, fallidos: 0, en_espera: 1 } : cola));
    render(<AvisosAutomaticos />);
    expect(await screen.findByText('Llegó un paquete · Ana Ejemplo')).toBeInTheDocument();
    expect(screen.getByText('La comunidad todavía no tiene su número de WhatsApp.')).toBeInTheDocument();
    expect(screen.getByText('Edificio Mirador', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText(/Cuando la portería recibe un paquete\. Le llega a quienes viven en esa unidad\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar los que esperan' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Enviados: 0. No salieron: 0. Siguen en espera: 1.'));
    expect(panel).toHaveBeenCalledWith('/api/v1/comunidades/whatsapp/envios/despachar', { method: 'POST', body: {} });
  });
});
