import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => vi.fn());
vi.mock('@/utils/api', () => ({
  apiFetch: api,
  isLikelyHtmlErrorBody: () => false,
  ApiError: class ApiError extends Error {},
}));
vi.mock('@/utils/anonIdGenerator', () => ({ default: () => 'isolated-public-history' }));

import { getTicketByNumber } from './ticketService';

beforeEach(() => {
  api.mockReset();
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Network forbidden in public history scope tests'); }));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('public detail history scope passthrough', () => {
  const response = { id: 400, tipo: 'municipio', nro_ticket: 'M-400', estado: 'en_proceso',
    mensajes: [{ id: 1, mensaje: 'Mensaje vinculado', es_admin: 0, timestamp: '2026-10-14T10:00:00Z' }] };
  it('preserves the optional backend descriptor through the existing actual detail normalizer', async () => {
    const scope = { contract_version: 'tickets.history_scope.v1', scope: 'ticket_comments_only',
      legacy_conversations_included: false, retryable: false, notice: 'Texto recibido del backend' };
    api.mockResolvedValue({ ...response, history_scope: scope });
    const detail = await getTicketByNumber('M-400', '9999');
    expect(detail.history_scope).toEqual(scope);
    expect(detail.messages?.[0].content).toBe('Mensaje vinculado');
    expect(api).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledWith('/api/tickets/municipio/por_numero/M-400?pin=9999',
      { skipAuth: true, sendAnonId: true, sendEntityToken: true, pin: '9999' });
  });
  it('keeps older responses without the descriptor compatible without extra reads', async () => {
    api.mockResolvedValue(response);
    const detail = await getTicketByNumber('M-400', '9999');
    expect(detail.history_scope).toBeUndefined();
    expect(detail.messages?.[0].content).toBe('Mensaje vinculado');
    expect(api).toHaveBeenCalledTimes(1);
  });

  it('reads the state under the name the detail uses, without touching a state that already came', async () => {
    api.mockResolvedValue({ id: 401, tipo: 'municipio', id_ticket: 'M-401', estado_ticket: 'en_proceso', nombre_completo_solicitante: 'No especificado', mensajes: response.mensajes });
    const detail = await getTicketByNumber('M-401', '9999');
    expect(detail.estado).toBe('en_proceso');
    expect(detail.nro_ticket).toBe('M-401');
    expect(detail.display_name).toBeUndefined();
    api.mockResolvedValue({ ...response, estado: 'resuelto', estado_ticket: 'en_proceso' });
    expect((await getTicketByNumber('M-400', '9999')).estado).toBe('resuelto');
  });
  it.each([401, 403])('answers «not found» when only the team address refuses with %s', async (refusal) => {
    const error = (status: number) => Object.assign(new Error(String(status)), { status });
    api.mockRejectedValueOnce(error(404)).mockRejectedValueOnce(error(404)).mockRejectedValueOnce(error(refusal));
    await expect(getTicketByNumber('M-999', '9999')).rejects.toMatchObject({ status: 404 });
  });
  it('keeps a wrong PIN as such when the public address itself says so', async () => {
    api.mockRejectedValueOnce(Object.assign(new Error('403'), { status: 403 }));
    await expect(getTicketByNumber('M-999', '9999')).rejects.toMatchObject({ status: 403 });
  });
});
