import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const panel = vi.hoisted(() => vi.fn());
vi.mock('./comunidadesApi', () => ({ panel, mensaje: (error: unknown) => String(error) }));
vi.mock('./ComunidadExpensas', () => ({ dinero: (valor: string) => `$ ${valor}` }));

import GestionesCobro from './GestionesCobro';
import PreguntasFrecuentes from './PreguntasFrecuentes';

const abrir = (texto: RegExp) => { const d = screen.getByText(texto).closest('details')!; d.open = true; fireEvent(d, new Event('toggle')); };

describe('collection steps and frequent questions', () => {
  beforeEach(() => panel.mockReset());

  it('records a step with its promise only when one was made', async () => {
    const vista = { unidades: [{ unidad: '3B', debe: '84500.00', titular: 'Ana', gestiones: [], sin_gestion: true, compromiso_vencido: false }],
      tipos: [{ clave: 'llamada', texto: 'Llamada' }], resultados: [{ clave: 'sin_respuesta', texto: 'Sin respuesta' }, { clave: 'promete_pagar', texto: 'Se comprometió a pagar' }],
      resumen: { con_deuda: 1, sin_gestion: 1, compromisos_vencidos: 0 } };
    panel.mockImplementation(() => Promise.resolve(vista));
    render(<GestionesCobro comunidadId={7} moneda="ARS" />);
    abrir(/Gestión de cobro/);
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar gestión' }));
    expect(screen.queryByLabelText('Fecha del compromiso')).toBeNull();
    fireEvent.change(screen.getByLabelText('Qué resultó'), { target: { value: 'promete_pagar' } });
    fireEvent.change(screen.getByLabelText('Fecha del compromiso'), { target: { value: '2027-01-10' } });
    fireEvent.change(screen.getByLabelText('Importe comprometido'), { target: { value: '50000,50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar gestión' }));
    await waitFor(() => expect(panel).toHaveBeenCalledWith('/api/v1/comunidades/7/cobranza/gestiones', { method: 'POST',
      body: { unidad: '3B', tipo: 'llamada', resultado: 'promete_pagar', nota: null, compromiso_fecha: '2027-01-10', compromiso_importe: '50000.50' } }));
  });

  it('adds and removes a frequent question', async () => {
    const item = { id: 3, pregunta: '¿Horario de la pileta?', respuesta: 'De 9 a 21 h.', consultas: 4 };
    panel.mockImplementation(() => Promise.resolve({ preguntas: [item], mas_consultadas: [item] }));
    render(<PreguntasFrecuentes comunidadId={7} />);
    abrir(/Preguntas frecuentes que responde/);
    expect(await screen.findByText('4 consultas')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Pregunta'), { target: { value: '¿Dónde dejo las llaves?' } });
    fireEvent.change(screen.getByLabelText('Respuesta'), { target: { value: 'En portería.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar pregunta' }));
    await waitFor(() => expect(panel).toHaveBeenCalledWith('/api/v1/comunidades/7/preguntas', { method: 'POST', body: { pregunta: '¿Dónde dejo las llaves?', respuesta: 'En portería.' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Quitar la pregunta: ¿Horario de la pileta?' }));
    await waitFor(() => expect(panel).toHaveBeenCalledWith('/api/v1/comunidades/7/preguntas/3', { method: 'DELETE' }));
  });
});
