import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ComunidadOperacion from './ComunidadOperacion';

const panel = vi.hoisted(() => vi.fn());
vi.mock('./comunidadesApi', () => ({ panel, mensaje: () => 'No se pudo.' }));
vi.mock('./LecturasAviso', () => ({ default: () => null }));

describe('ComunidadOperacion · avisos por perfil', () => {
  beforeEach(() => {
    panel.mockReset().mockImplementation(async (ruta: string, opciones?: { method?: string }) => {
      if (opciones?.method === 'POST') return { aviso: { id: 9 } };
      if (ruta.endsWith('/reclamos')) return { reclamos: [], categorias: [] };
      return { avisos: [{ id: 1, titulo: 'Asamblea extraordinaria', cuerpo: 'Se vota la obra.', publicado_en: null,
        destinatarios: 'propietarios', destinatarios_texto: 'Solo propietarios' },
        { id: 2, titulo: 'Corte de agua', cuerpo: 'Martes.', publicado_en: null, destinatarios: 'todos', destinatarios_texto: 'Todos' }] };
    });
  });

  it('publishes for the chosen profile and labels segmented notices', async () => {
    render(<ComunidadOperacion comunidadId={7} unidades={['3B']} onCambio={() => undefined} />);
    expect(await screen.findByText('Solo propietarios')).toBeInTheDocument();
    expect(screen.queryByText('Todos')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Publicar aviso' }));
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Renovación de contratos' } });
    fireEvent.change(screen.getByLabelText('Texto'), { target: { value: 'Traé tu contrato.' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Solo inquilinos' }));
    expect(screen.getByText(/No aparece en el enlace de cuentas claras/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Publicar aviso' }));
    await waitFor(() => expect(panel).toHaveBeenCalledWith('/api/v1/comunidades/7/avisos',
      { method: 'POST', body: { titulo: 'Renovación de contratos', cuerpo: 'Traé tu contrato.', destinatarios: 'inquilinos' } }));
  });
});
