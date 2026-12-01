import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Plain-language guide for whoever manages the organization's website: which
 * integration to choose and where to paste it, step by step, for common platforms.
 */
export default function EmbedGuide({ tenantSlug, siteOrigin }: { tenantSlug: string; siteOrigin: string }) {
  const example = `${siteOrigin}/iframe/ejemplo/${tenantSlug}`;
  const direct = `${siteOrigin}/t/${tenantSlug}`;
  return (
    <section aria-labelledby="embed-guide-title" className="space-y-5 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h3 id="embed-guide-title" className="text-lg font-semibold">Cómo sumar el asistente a tu sitio web</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            No hace falta programar. Elegí cómo querés mostrarlo, copiá el código de abajo y pegalo en tu sitio.
            Lo puede hacer quien publica contenido en la web del organismo.
          </p>
        </div>
        <Button asChild variant="outline" className="min-h-11">
          <a href={example} target="_blank" rel="noopener noreferrer">
            <ExternalLink aria-hidden="true" className="mr-2 h-4 w-4" />Ver ejemplo funcionando
          </a>
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-md border p-3">
          <h4 className="font-semibold">1. Burbuja de chat en todas las páginas</h4>
          <p className="mt-1 text-sm text-muted-foreground">Un botón en la esquina que abre el chat. Ideal para que esté siempre a mano.</p>
          <p className="mt-2 text-sm">Usá: <b>Copiar script (recomendado)</b>.</p>
        </div>
        <div className="rounded-md border p-3">
          <h4 className="font-semibold">2. Dentro de una página</h4>
          <p className="mt-1 text-sm text-muted-foreground">El asistente completo, con temas y fuentes, como una sección más (por ejemplo «Atención ciudadana»).</p>
          <p className="mt-2 text-sm">Usá: <b>Copiar código para insertar en una página</b>.</p>
        </div>
        <div className="rounded-md border p-3">
          <h4 className="font-semibold">3. Un enlace directo</h4>
          <p className="mt-1 text-sm text-muted-foreground">Para botones, redes sociales o códigos QR. No hay que pegar código.</p>
          <p className="mt-2 break-all text-sm"><a className="underline" href={direct} target="_blank" rel="noopener noreferrer">{direct}</a></p>
        </div>
      </div>

      <div>
        <h4 className="font-semibold">Dónde pegar el código según tu plataforma</h4>
        <ul className="mt-2 space-y-2 text-sm">
          <li><b>WordPress:</b> editá la página, agregá un bloque <b>«HTML personalizado»</b> y pegá el código. Para la burbuja en todo el sitio, usá un plugin para insertar código en el pie (por ejemplo «Insertar encabezados y pies de página»).</li>
          <li><b>Google Sites:</b> menú <b>Insertar → Incorporar → Insertar código</b>, pegá el código y ajustá el tamaño del recuadro.</li>
          <li><b>Joomla, Drupal u otros:</b> usá un bloque o módulo de tipo <b>HTML</b> y pegá el código.</li>
          <li><b>Sitio hecho a medida:</b> pegá el código en el HTML de la página; la burbuja va justo antes de <code>&lt;/body&gt;</code>.</li>
        </ul>
      </div>

      <div className="rounded-md bg-muted p-3 text-sm">
        <b>Antes de publicar:</b> probalo en una página de prueba. Si tu sitio tiene una política de seguridad (CSP),
        pedí a quien lo administra que permita <code>{new URL(siteOrigin).host}</code> en <code>frame-src</code> y <code>script-src</code>.
        Para usar la voz dentro de tu sitio, el código ya incluye el permiso de micrófono.
      </div>
    </section>
  );
}
