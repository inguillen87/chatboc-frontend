import { Building2, CalendarHeart, Gavel, LayoutDashboard, Megaphone, Receipt, Users, Wallet, type LucideIcon } from 'lucide-react';

export type Area = 'resumen' | 'expensas' | 'cobranza' | 'facturas' | 'atencion' | 'vida' | 'consejo' | 'vecinos';

/**
 * Each part of the panel has one colour, everywhere: its tab, its quick action and its reminders.
 * People find things by colour long before they read a word. Classes are written out in full so
 * Tailwind keeps them; each pair is legible in light and dark mode.
 */
export const AREAS: Record<Area, { icono: LucideIcon; chip: string; activo: string; borde: string; texto: string }> = {
  resumen: { icono: LayoutDashboard, chip: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300', activo: 'data-[state=active]:bg-indigo-500/15 data-[state=active]:text-indigo-700 dark:data-[state=active]:text-indigo-200', borde: 'border-l-indigo-500', texto: 'text-indigo-600 dark:text-indigo-300' },
  expensas: { icono: Receipt, chip: 'bg-sky-500/15 text-sky-600 dark:text-sky-300', activo: 'data-[state=active]:bg-sky-500/15 data-[state=active]:text-sky-700 dark:data-[state=active]:text-sky-200', borde: 'border-l-sky-500', texto: 'text-sky-600 dark:text-sky-300' },
  cobranza: { icono: Wallet, chip: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300', activo: 'data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-700 dark:data-[state=active]:text-emerald-200', borde: 'border-l-emerald-500', texto: 'text-emerald-600 dark:text-emerald-300' },
  facturas: { icono: Building2, chip: 'bg-amber-500/15 text-amber-600 dark:text-amber-300', activo: 'data-[state=active]:bg-amber-500/15 data-[state=active]:text-amber-700 dark:data-[state=active]:text-amber-200', borde: 'border-l-amber-500', texto: 'text-amber-600 dark:text-amber-300' },
  atencion: { icono: Megaphone, chip: 'bg-orange-500/15 text-orange-600 dark:text-orange-300', activo: 'data-[state=active]:bg-orange-500/15 data-[state=active]:text-orange-700 dark:data-[state=active]:text-orange-200', borde: 'border-l-orange-500', texto: 'text-orange-600 dark:text-orange-300' },
  vida: { icono: CalendarHeart, chip: 'bg-violet-500/15 text-violet-600 dark:text-violet-300', activo: 'data-[state=active]:bg-violet-500/15 data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-200', borde: 'border-l-violet-500', texto: 'text-violet-600 dark:text-violet-300' },
  consejo: { icono: Gavel, chip: 'bg-pink-500/15 text-pink-600 dark:text-pink-300', activo: 'data-[state=active]:bg-pink-500/15 data-[state=active]:text-pink-700 dark:data-[state=active]:text-pink-200', borde: 'border-l-pink-500', texto: 'text-pink-600 dark:text-pink-300' },
  vecinos: { icono: Users, chip: 'bg-teal-500/15 text-teal-600 dark:text-teal-300', activo: 'data-[state=active]:bg-teal-500/15 data-[state=active]:text-teal-700 dark:data-[state=active]:text-teal-200', borde: 'border-l-teal-500', texto: 'text-teal-600 dark:text-teal-300' },
};
