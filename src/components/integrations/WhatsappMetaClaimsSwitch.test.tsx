import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';

const apiFetch = vi.fn();
vi.mock('@/utils/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

import WhatsappMetaClaimsSwitch from './WhatsappMetaClaimsSwitch';

describe('WhatsappMetaClaimsSwitch', () => {
  beforeEach(() => apiFetch.mockReset());

  it('reads the state and turns it on with one tap', async () => {
    apiFetch.mockResolvedValueOnce({ enabled: false, required_fields: [] })
      .mockResolvedValueOnce({ enabled: true, required_fields: ['categoria', 'descripcion', 'ubicacion', 'telefono'] });
    render(<WhatsappMetaClaimsSwitch tenantSlug="junin" />);
    const toggle = await screen.findByRole('switch', { name: 'Reclamos por WhatsApp' });
    await waitFor(() => expect(toggle).not.toBeDisabled());
    fireEvent.click(toggle);
    await screen.findByText(/Se piden: categoría, descripción, ubicación, teléfono/);
    expect(apiFetch).toHaveBeenLastCalledWith('/api/admin/tenants/junin/whatsapp-meta-claims',
      expect.objectContaining({ method: 'PUT', body: { enabled: true } }));
  });

  it('says so when it cannot save', async () => {
    apiFetch.mockResolvedValueOnce({ enabled: false, required_fields: [] }).mockRejectedValueOnce(new Error('x'));
    render(<WhatsappMetaClaimsSwitch tenantSlug="junin" />);
    const toggle = await screen.findByRole('switch');
    await waitFor(() => expect(toggle).not.toBeDisabled());
    fireEvent.click(toggle);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar');
  });
});
