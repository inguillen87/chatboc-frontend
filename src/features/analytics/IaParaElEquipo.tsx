import { AudioLines, CheckCircle2, Image, MessageSquare, Mic, MinusCircle, Phone, RefreshCw, type LucideIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { OperationsAIProviderStatusV1 } from './analyticsTypes';

const CAPACIDADES: Array<[string, string, string, LucideIcon]> = [
  ['chat_responses', 'Responder mensajes', 'Entiende lo que escriben y contesta con tu información.', MessageSquare],
  ['vision', 'Leer fotos', 'Entiende la foto que mandan con un caso o un pedido.', Image],
  ['stt', 'Escuchar audios', 'Pasa a texto los mensajes de voz.', Mic],
  ['tts', 'Hablar con voz', 'Lee las respuestas en voz alta.', AudioLines],
  ['realtime_voice', 'Atender llamadas', 'Conversa por teléfono.', Phone],
];

/**
 * What the assistant can do for this organization, without the names of the providers or of the server's settings:
 * those are for whoever runs the platform.
 */
export function IaParaElEquipo({ status, loading, error, refetch }: { status?: OperationsAIProviderStatusV1; loading?: boolean; error?: unknown; refetch: () => void }) {
  const capacidades = (status?.openai_suite?.capabilities ?? {}) as unknown as Record<string, { runtime_configured?: boolean; live_verified?: boolean } | undefined>;
  // Another provider may be the one that answers the messages.
  const responde = status?.readiness?.chat_runtime_configured === true || capacidades.chat_responses?.runtime_configured === true;
  return (
    <section id="operations-ai-provider-status" data-testid="operations-ai-provider-status" aria-labelledby="ia-para-el-equipo" className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="ia-para-el-equipo" className="text-lg font-semibold">Qué puede hacer el asistente</h3>
          <p className="text-sm text-muted-foreground">Lo que está preparado hoy en la plataforma.</p>
        </div>
        <Button type="button" variant="outline" size="icon" className="h-11 w-11 shrink-0" onClick={refetch} disabled={loading} aria-label="Actualizar integraciones IA">
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
        </Button>
      </div>
      {error ? <p role="status" className="mt-3 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-100">No pudimos consultar el estado de la inteligencia artificial. El resto del tablero sigue funcionando.</p>
        : !status ? <p role="status" className="mt-3 text-sm text-muted-foreground">{loading ? 'Consultando…' : 'Todavía no hay información.'}</p>
          : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {CAPACIDADES.map(([clave, nombre, detalle, Icono]) => {
                const lista = clave === 'chat_responses' ? responde : capacidades[clave]?.runtime_configured === true;
                return (
                  <li key={clave} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-xl border border-border/70 bg-background p-3 lg:flex lg:flex-col">
                    <span className={cn('row-span-3 grid h-10 w-10 place-items-center rounded-xl', lista ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-muted text-muted-foreground')} aria-hidden="true"><Icono className="h-5 w-5" /></span>
                    <span className="text-sm font-semibold text-foreground lg:mt-2">{nombre}</span>
                    <span className="mt-0.5 text-sm text-muted-foreground">{detalle}</span>
                    <span className={cn('mt-auto inline-flex items-center gap-1.5 pt-1 text-sm lg:pt-2 font-semibold', lista ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground')}>
                      {lista ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : <MinusCircle className="h-4 w-4" aria-hidden="true" />}{lista ? 'Preparado' : 'Todavía no'}</span>
                  </li>
                );
              })}
            </ul>
          )}
    </section>
  );
}
