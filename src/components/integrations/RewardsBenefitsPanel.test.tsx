import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RewardsBenefitsPanel from './RewardsBenefitsPanel';

const apiFetch = vi.fn();
vi.mock('@/utils/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

describe('RewardsBenefitsPanel', () => {
  beforeEach(() => apiFetch.mockReset());

  it('loads, edits and saves the benefits and point rules', async () => {
    apiFetch.mockResolvedValueOnce({ redemptions: [], rules: { welcome_points: 100, encuesta: 50 } });
    render(<RewardsBenefitsPanel tenantSlug="junin" />);
    expect(await screen.findByText(/beneficios de demostración/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Agregar beneficio' }));
    fireEvent.change(screen.getByLabelText('Nombre del beneficio 1'), { target: { value: 'Entrada al cine' } });
    apiFetch.mockResolvedValueOnce({ redemptions: [{ id: 'entrada_al_cine', label: 'Entrada al cine', points_cost: 100 }], rules: {} });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar puntos y beneficios' }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Guardado'));
    const [, options] = apiFetch.mock.calls[1];
    expect(options.method).toBe('PUT');
    expect(options.body.redemptions[0]).toMatchObject({ label: 'Entrada al cine', points_cost: 100 });
    expect(options.body.rules).toEqual({ welcome_points: 100, encuesta: 50 });
  });
});
