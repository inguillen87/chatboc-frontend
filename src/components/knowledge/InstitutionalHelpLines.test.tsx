import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import InstitutionalHelpLines, { asksForHelpLines, readHelpLines } from './InstitutionalHelpLines';

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('@/utils/api', () => ({ apiFetch }));

beforeEach(() => apiFetch.mockReset());
afterEach(cleanup);

describe('InstitutionalHelpLines', () => {
  it('recognises only a message that is, whole, a request for help', () => {
    for (const text of ['ayuda', 'AYUDA!', 'Emergencia', 'necesito ayuda', 'Teléfonos útiles', ' urgencia ']) expect(asksForHelpLines(text)).toBe(true);
    for (const text of ['ayuda con mi trámite', 'hay una emergencia en la plaza', 'hola', '', 'necesito ayuda para sacar el certificado']) expect(asksForHelpLines(text)).toBe(false);
  });

  it('shows each phone as a link that dials it, takes the focus and can be closed', () => {
    const cerrar = vi.fn();
    render(<InstitutionalHelpLines lines={[{ name: 'Emergencias médicas', phone: '107', note: 'gratis, las 24 horas' }, { name: 'Guardia urbana', phone: '0800 555 0100' }]} onClose={cerrar} />);
    expect(screen.getByRole('heading', { name: 'Teléfonos de ayuda' })).toHaveFocus();
    expect(screen.getByRole('link', { name: '107' })).toHaveAttribute('href', 'tel:107');
    expect(screen.getByRole('link', { name: '0800 555 0100' })).toHaveAttribute('href', 'tel:08005550100');
    expect(screen.getByText(/Emergencias médicas \(gratis, las 24 horas\)\./)).toBeInTheDocument();
    expect(screen.getByText('Si alguien está en peligro ahora, llamá ya.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar y seguir consultando' }));
    expect(cerrar).toHaveBeenCalledOnce();
  });

  it('reads the public list of this organization and treats any failure as «none loaded»', async () => {
    apiFetch.mockResolvedValueOnce({ lines: [{ name: 'Emergencias médicas', phone: '107' }] });
    expect(await readHelpLines('municipio-demo')).toEqual([{ name: 'Emergencias médicas', phone: '107', note: '' }]);
    expect(apiFetch.mock.calls[0][0]).toBe('/api/public/tenants/municipio-demo/help-lines');
    apiFetch.mockRejectedValueOnce(new Error('sin red'));
    expect(await readHelpLines('municipio-demo')).toEqual([]);
    apiFetch.mockResolvedValueOnce({ lines: 'roto' });
    expect(await readHelpLines('municipio-demo')).toEqual([]);
  });
});
