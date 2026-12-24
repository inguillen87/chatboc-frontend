import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => vi.fn());
vi.mock('@/utils/api', () => ({ apiFetch: api }));
import AvisosDispositivo from './AvisosDispositivo';

const CLAVE = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/synthetic';
const montar = (permiso: NotificationPermission, existente: unknown = null) => {
  const subscribe = vi.fn(async () => ({ endpoint: ENDPOINT })), getSubscription = vi.fn(async () => existente);
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ pushManager: { subscribe, getSubscription } }) } });
  vi.stubGlobal('PushManager', class {}); vi.stubGlobal('Notification', { requestPermission: vi.fn(async () => permiso) });
  render(<AvisosDispositivo />);
  return { subscribe };
};
beforeEach(() => { api.mockReset().mockImplementation(async (_ruta: string, init?: { method?: string }) => init?.method ? { activo: true, entregados: 1 } : { clave: CLAVE }); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('notices on this device', () => {
  it('subscribes with the server key and registers only the device address', async () => {
    const { subscribe } = montar('granted');
    fireEvent.click(await screen.findByRole('button', { name: 'Activar avisos acá' }));
    expect(await screen.findByText(/Este dispositivo te avisa cuando/)).toBeInTheDocument();
    const opciones = subscribe.mock.calls[0][0] as { userVisibleOnly: boolean; applicationServerKey: Uint8Array };
    expect([opciones.userVisibleOnly, opciones.applicationServerKey.length, opciones.applicationServerKey[0]]).toEqual([true, 65, 4]);
    expect(api.mock.calls.at(-1)).toEqual(['/api/admin/push', expect.objectContaining({ method: 'POST', body: { endpoint: ENDPOINT } })]);
    fireEvent.click(screen.getByRole('button', { name: 'Mandar una prueba' }));
    expect(await screen.findByText(/Aviso de prueba enviado/)).toBeInTheDocument();
  });
  it('explains what to do when the browser blocks notifications, and asks the server for nothing', async () => {
    const { subscribe } = montar('denied');
    fireEvent.click(await screen.findByRole('button', { name: 'Activar avisos acá' }));
    expect(await screen.findByText(/están bloqueadas/)).toBeInTheDocument();
    expect(subscribe).not.toHaveBeenCalled(); expect(api).not.toHaveBeenCalled();
  });
  it('drops a subscription made with an older server key', async () => {
    const unsubscribe = vi.fn(async () => true);
    montar('granted', { endpoint: ENDPOINT, options: { applicationServerKey: new Uint8Array([4, 1, 2]).buffer }, unsubscribe });
    await waitFor(() => expect(unsubscribe).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Activar avisos acá' })).toBeInTheDocument();
  });
});

describe('the worker side', () => {
  it('shows a fixed sentence without reading anything from the notice, and opens the panel on tap', async () => {
    const oyentes: Record<string, (event: unknown) => void> = {}, showNotification = vi.fn(async () => undefined), openWindow = vi.fn(async () => undefined);
    const self = { addEventListener: (nombre: string, f: (event: unknown) => void) => { oyentes[nombre] ??= f; if (nombre === 'push' || nombre === 'notificationclick') oyentes[nombre] = f; },
      registration: { showNotification, active: null }, clients: { matchAll: async () => [], openWindow }, caches: { keys: async () => [], has: async () => true, open: async () => ({}) }, skipWaiting: async () => undefined };
    vm.runInNewContext(readFileSync('public/sw-cache-hygiene.js', 'utf8'), { self, Promise });
    let espera: Promise<unknown> = Promise.resolve();
    const data = { text: () => { throw new Error('the notice must not be read'); } };
    oyentes.push({ data, waitUntil: (p: Promise<unknown>) => { espera = p; } }); await espera;
    expect(showNotification).toHaveBeenCalledWith('Chatboc: pidieron que los llamen', expect.objectContaining({ tag: 'chatboc-demo-contacto', data: { url: '/superadmin?section=demos' } }));
    oyentes.notificationclick({ notification: { close: vi.fn() }, waitUntil: (p: Promise<unknown>) => { espera = p; } }); await espera;
    expect(openWindow).toHaveBeenCalledWith('/superadmin?section=demos');
  });
});
