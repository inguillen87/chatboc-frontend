import { useEffect, useState } from 'react';
import { useVocabulario } from './vocabulario';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { mensaje, panel } from './comunidadesApi';

interface Acta {
  administracion: string | null; comunidad: string; direccion: string | null; abierta_en: string | null; cerrada_en: string | null;
  pregunta: string; estado: string; quorum_pct: string | null; quorum_alcanzado: boolean; mayoria_texto: string;
  ganadora: string | null; resultado_valido: boolean | null; participacion_pct: string; unidades_que_votaron: number; unidades_total: number;
  opciones: { indice: number; texto: string; unidades: number; coeficiente: string }[];
  votos: { unidad: string; opcion: string | null; coeficiente: string; canal: string }[];
}
const fecha = (iso: string | null) => iso ? new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const pct = (valor: string) => `${Number(valor).toLocaleString('es-AR')} %`;

/** What the vote decided, how and with whose vote: a record ready to print, sign and attach to the minutes. */
export function conclusion(acta: Pick<Acta, 'ganadora' | 'resultado_valido' | 'quorum_alcanzado' | 'estado'>): string {
  const cierre = acta.estado === 'abierta' ? 'Por ahora' : 'Resultado';
  if (!acta.quorum_alcanzado) return `${cierre}: no se alcanzó el quórum, la decisión no es válida.`;
  if (!acta.ganadora) return `${cierre}: ninguna opción alcanzó la mayoría requerida.`;
  return `${cierre}: «${acta.ganadora}», con quórum y la mayoría requerida.`;
}

export default function ActaVotacion({ comunidadId, votacionId, onCerrar }: { comunidadId: number; votacionId: number | null; onCerrar: () => void }) {
  const voc = useVocabulario();
  const [acta, setActa] = useState<Acta | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  useEffect(() => {
    if (votacionId === null) return;
    setActa(null); setFallo(null);
    panel<{ acta: Acta }>(`/api/v1/comunidades/${comunidadId}/votaciones/${votacionId}/acta`)
      .then((data) => setActa(data.acta)).catch((error) => setFallo(mensaje(error)));
  }, [comunidadId, votacionId]);

  return <Dialog open={votacionId !== null} onOpenChange={(open) => { if (!open) onCerrar(); }}>
    <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto print:max-h-none print:overflow-visible">
      <style>{`@media print { body * { visibility: hidden !important; } #acta-imprimible, #acta-imprimible * { visibility: visible !important; }
        #acta-imprimible { position: absolute; inset: 0; padding: 24px; background: #fff; color: #111; } .no-imprimir { display: none !important; } }`}</style>
      <div id="acta-imprimible">
        <DialogTitle className="text-xl">Acta de votación</DialogTitle>
        <DialogDescription className="sr-only">Resultado de la votación y el voto de cada unidad, listo para imprimir.</DialogDescription>
        {fallo && <p role="alert" className="mt-3 text-sm">{fallo}</p>}
        {!fallo && !acta && <p className="mt-3 text-sm text-muted-foreground">Preparando el acta…</p>}
        {acta && <>
          <p className="mt-1 text-sm text-muted-foreground">{acta.comunidad}{acta.direccion ? ` · ${acta.direccion}` : ''}{acta.administracion ? ` · ${acta.administracion}` : ''}</p>
          <p className="mt-4 text-base font-semibold">{acta.pregunta}</p>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Abierta</dt><dd>{fecha(acta.abierta_en)}</dd>
            <dt className="text-muted-foreground">Cerrada</dt><dd>{acta.estado === 'abierta' ? 'Sigue abierta' : fecha(acta.cerrada_en)}</dd>
            <dt className="text-muted-foreground">Quórum requerido</dt><dd>{acta.quorum_pct ? pct(acta.quorum_pct) : 'Sin quórum mínimo'}</dd>
            <dt className="text-muted-foreground">Mayoría</dt><dd>{acta.mayoria_texto}</dd>
            <dt className="text-muted-foreground">Participación</dt><dd>{pct(acta.participacion_pct)} ({acta.unidades_que_votaron} de {acta.unidades_total} {voc.unidades})</dd>
          </dl>
          <table className="mt-4 w-full text-sm"><caption className="sr-only">Resultado por opción</caption>
            <thead className="text-left"><tr className="border-b border-border"><th scope="col" className="py-2">Opción</th>
              <th scope="col" className="py-2 text-right">Coeficiente</th><th scope="col" className="py-2 text-right">Unidades</th></tr></thead>
            <tbody>{acta.opciones.map((o) => <tr key={o.indice} className="border-b border-border/60"><td className="py-1.5">{o.texto}</td>
              <td className="py-1.5 text-right tabular-nums">{pct(o.coeficiente)}</td><td className="py-1.5 text-right tabular-nums">{o.unidades}</td></tr>)}</tbody>
          </table>
          <p className="mt-3 font-semibold">{conclusion(acta)}</p>
          <h3 className="mt-5 font-semibold">Voto de cada unidad</h3>
          {!acta.votos.length ? <p className="text-sm text-muted-foreground">Nadie votó todavía.</p>
            : <table className="mt-2 w-full text-sm"><thead className="text-left"><tr className="border-b border-border">
              <th scope="col" className="py-2">{voc.Unidad}</th><th scope="col" className="py-2">Voto</th><th scope="col" className="py-2 text-right">Coeficiente</th><th scope="col" className="py-2">Canal</th></tr></thead>
              <tbody>{acta.votos.map((v) => <tr key={v.unidad} className="border-b border-border/60"><td className="py-1.5">{v.unidad}</td><td className="py-1.5">{v.opcion}</td>
                <td className="py-1.5 text-right tabular-nums">{pct(v.coeficiente)}</td><td className="py-1.5">{v.canal}</td></tr>)}</tbody></table>}
          <div className="mt-10 grid grid-cols-2 gap-8 text-sm"><p className="border-t border-border pt-2">Firma de la administración</p><p className="border-t border-border pt-2">Firma del consejo de propietarios</p></div>
        </>}
      </div>
      {acta && <Button className="no-imprimir mt-2 w-full sm:w-auto" onClick={() => window.print()}>
        <Printer className="mr-2 h-4 w-4" aria-hidden="true" />Imprimir o guardar como PDF</Button>}
    </DialogContent>
  </Dialog>;
}
