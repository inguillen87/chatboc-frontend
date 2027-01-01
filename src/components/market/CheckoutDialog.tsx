import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ShieldCheck } from 'lucide-react';

interface CheckoutDialogProps {
  open: boolean;
  defaultName?: string;
  defaultPhone?: string;
  onClose: () => void;
  onSubmit: (payload: { name?: string; phone: string }) => void;
  isSubmitting?: boolean;
}

export default function CheckoutDialog({
  open,
  defaultName,
  defaultPhone,
  onClose,
  onSubmit,
  isSubmitting,
}: CheckoutDialogProps) {
  const [name, setName] = useState(defaultName ?? '');
  const [phone, setPhone] = useState(defaultPhone ?? '');

  useEffect(() => {
    if (open) {
      setName(defaultName ?? '');
      setPhone(defaultPhone ?? '');
    }
  }, [defaultName, defaultPhone, open]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!phone.trim()) return;
    onSubmit({ name: name.trim() || undefined, phone: phone.trim() });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Datos para confirmar el pedido</DialogTitle>
          <DialogDescription>
            Necesitamos tu teléfono para enviarte el detalle por WhatsApp o SMS.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="market-name">Nombre</Label>
            <Input
              id="market-name"
              autoComplete="name"
              placeholder="Tu nombre"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="market-phone">Teléfono *</Label>
            <Input
              id="market-phone"
              autoComplete="tel"
              inputMode="tel"
              placeholder="Ej. +54 9 11 1234-5678"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              required
            />
          </div>

          <div className="flex gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:border-emerald-400/30 dark:text-emerald-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Si el comercio cobra online, el pago se abre en un checkout seguro. No pedimos datos de tarjeta en el chat.
            </p>
          </div>

          <DialogFooter>
            <Button variant="outline" type="button" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!phone.trim() || isSubmitting}>
              {isSubmitting ? 'Enviando...' : 'Continuar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
