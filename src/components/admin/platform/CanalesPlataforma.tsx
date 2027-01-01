import React, { useState } from 'react';
import { ListChecks, Plus, ToggleRight } from 'lucide-react';

import { WhatsappInventoryPanel, type WhatsappInventoryPanelProps } from '@/components/admin/WhatsappInventoryPanel';
import { idSolapa, SolapasPanel } from '@/components/ui/solapas-panel';
import { cn } from '@/lib/utils';
import { PlatformActivationsCard } from './PlatformActivationsCard';

type Vista = 'numeros' | 'registrar' | 'activar';

/** The numbers of the platform, one job at a time: see them, add one, or decide which answer to everybody. */
export default function CanalesPlataforma(props: Omit<WhatsappInventoryPanelProps, 'parte'>) {
  const [vista, setVista] = useState<Vista>('numeros');
  return (
    <div className="grid gap-3">
      <SolapasPanel nombre="Canales" panelId="platform-canales" activa={vista} onCambiar={(id) => setVista(id as Vista)} solapas={[
        { id: 'numeros', label: 'Números', icon: ListChecks, aviso: props.loading || props.error ? null : String(props.numbers.length) },
        { id: 'registrar', label: 'Registrar un número', icon: Plus },
        { id: 'activar', label: 'Activaciones', icon: ToggleRight },
      ]} />
      <div id="platform-canales" role="tabpanel" aria-labelledby={idSolapa('platform-canales', vista)}>
        <div className={cn(vista === 'activar' && 'hidden')}><WhatsappInventoryPanel {...props} parte={vista === 'registrar' ? 'alta' : 'lista'} /></div>
        {vista === 'activar' ? <PlatformActivationsCard /> : null}
      </div>
    </div>
  );
}
