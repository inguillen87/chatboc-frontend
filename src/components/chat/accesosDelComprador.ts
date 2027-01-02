import { ListChecks, Megaphone, ShoppingCart, Store, Ticket, UserRound, type LucideIcon } from 'lucide-react';

export interface Acceso { label: string; icon: LucideIcon; path: string }

const COMERCIO: Acceso[] = [
  { label: 'Ver catálogo', icon: Store, path: '/productos' },
  { label: 'Mi carrito', icon: ShoppingCart, path: '/cart' },
  { label: 'Mis pedidos', icon: ListChecks, path: '/portal/pedidos' },
  { label: 'Mis consultas', icon: Ticket, path: '/portal/reclamos' },
];
const INSTITUCION: Acceso[] = [
  { label: 'Mis gestiones', icon: Ticket, path: '/portal/reclamos' },
  { label: 'Novedades', icon: Megaphone, path: '/portal/noticias' },
  { label: 'Encuestas', icon: ListChecks, path: '/portal/encuestas' },
  { label: 'Mi cuenta', icon: UserRound, path: '/portal/cuenta' },
];

/** Shortcuts of whoever writes in the chat. A town hall has no cart, and every one of them opens a screen that exists. */
export function accesosDelComprador(tenant: { tipo?: unknown; vertical?: unknown; kind?: unknown } | null | undefined): Acceso[] {
  const rubro = [tenant?.tipo, tenant?.vertical, tenant?.kind].map((x) => String(x ?? '').toLowerCase()).join(' ');
  return /municip|gobierno|government|public|coleg|escuela|educa|school/.test(rubro) ? INSTITUCION : COMERCIO;
}
