import { ArrowRight, ShoppingBag } from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';

import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';

/**
 * The cart, always at hand while shopping: how much is in it, the total when it is known, and the way to pay.
 * It leaves room at the right for the chat button. Nothing is drawn while the cart is empty.
 */
export default function BarraCarrito({ cantidad, total, href }: { cantidad: number; total?: string | null; href: string }) {
  const quieto = useMovimientoReducido();
  if (cantidad <= 0) return null;
  return (
    <>
      {/* So the last products can be scrolled clear of the bar. */}
      <div aria-hidden="true" className="h-20" />
      <motion.div
        initial={quieto ? false : { y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={quieto ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32 }}
        className="fixed bottom-4 left-4 right-24 z-40 print:hidden sm:left-1/2 sm:right-auto sm:-ml-[13rem] sm:w-[26rem]"
      >
        <Link to={href} data-testid="barra-carrito"
          className="group flex min-h-14 items-center gap-3 rounded-2xl bg-primary px-4 py-2 text-primary-foreground shadow-xl transition-transform hover:-translate-y-0.5 motion-reduce:transform-none">
          <ShoppingBag className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-sm font-semibold" aria-live="polite">{cantidad === 1 ? '1 producto' : `${cantidad} productos`}</span>
            {total ? <span className="block text-sm tabular-nums">{total}</span> : null}
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold">
            Ver carrito
            <ArrowRight className="hidden h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transform-none min-[420px]:block" aria-hidden="true" />
          </span>
        </Link>
      </motion.div>
    </>
  );
}
