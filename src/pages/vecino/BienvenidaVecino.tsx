import React, { useEffect, useState } from 'react';
import { Home, Vote, Wallet, Wrench } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { CHATBOC_AGENT_AVATAR } from '@/utils/brandAssets';
import { useT } from './idioma';

export const BIENVENIDA_VISTA = 'chatboc_vecino_bienvenida';
const yaVista = () => { try { return window.localStorage.getItem(BIENVENIDA_VISTA) === '1'; } catch { return true; } };

/**
 * The first time a neighbour opens their portal on a phone: one screen that says what it is for.
 * It is shown once per device and never again; where the device keeps nothing (private mode), it is not shown at all.
 */
export default function BienvenidaVecino({ nombre, comunidad }: { nombre: string; comunidad: string }) {
  const { t } = useT();
  const [abierta, setAbierta] = useState(false);
  useEffect(() => { if (!yaVista()) setAbierta(true); }, []);
  const cerrar = () => { setAbierta(false); try { window.localStorage.setItem(BIENVENIDA_VISTA, '1'); } catch { /* nothing to keep */ } };
  const filas: [typeof Wallet, string, string, string][] = [
    [Wallet, 'bg-emerald-500', t('bienvenidaCuenta'), t('bienvenidaCuentaTexto')],
    [Vote, 'bg-pink-500', t('bienvenidaVoz'), t('bienvenidaVozTexto')],
    [Wrench, 'bg-orange-500', t('bienvenidaGestion'), t('bienvenidaGestionTexto')],
  ];
  return <Dialog open={abierta} onOpenChange={(open) => { if (!open) cerrar(); }}>
    <DialogContent className="max-h-[92dvh] w-[calc(100vw-2rem)] max-w-md overflow-y-auto rounded-3xl p-6">
      <img src={CHATBOC_AGENT_AVATAR} alt="" className="mx-auto h-20 w-20 drop-shadow-lg" />
      <DialogTitle className="text-center text-2xl font-bold leading-tight">{t('bienvenidaTitulo', { n: nombre.split(' ')[0] })}</DialogTitle>
      <DialogDescription className="text-center text-base text-muted-foreground">{t('bienvenidaDe', { c: comunidad })}</DialogDescription>
      <ul className="mt-2 space-y-3">{filas.map(([Icono, color, titulo, texto]) => <li key={titulo} className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white ${color}`}><Icono className="h-5 w-5" aria-hidden="true" /></span>
        <span className="min-w-0"><b className="block">{titulo}</b><span className="block text-sm text-muted-foreground">{texto}</span></span></li>)}</ul>
      <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><Home className="h-4 w-4 shrink-0" aria-hidden="true" />{t('bienvenidaGuardar')}</p>
      <button type="button" onClick={cerrar} autoFocus
        className="mt-2 min-h-12 w-full rounded-2xl bg-primary px-4 text-base font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
        {t('bienvenidaEmpezar')}</button>
    </DialogContent>
  </Dialog>;
}
