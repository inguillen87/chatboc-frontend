export default function DataDeletionPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <section className="mx-auto w-full max-w-4xl px-5 py-12 sm:px-8">
        <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-primary">Chatboc.ar</p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Eliminación de datos</h1>
        <p className="mt-4 max-w-3xl text-base leading-7 text-muted-foreground">
          Esta página informa cómo solicitar la eliminación, rectificación o acceso a datos personales
          tratados por Chatboc.ar o por una organización que usa Chatboc.ar como plataforma de atención.
        </p>

        <div className="mt-10 space-y-8 text-sm leading-7 sm:text-base">
          <section>
            <h2 className="text-xl font-semibold">Cómo pedir la eliminación</h2>
            <p className="mt-3 text-muted-foreground">
              Enviá un email a{" "}
              <a className="text-primary underline underline-offset-4" href="mailto:info@chatboc.ar">
                info@chatboc.ar
              </a>{" "}
              con el asunto "Eliminación de datos". Incluí el canal usado, por ejemplo WhatsApp, widget
              web, email, llamada o cuenta de plataforma, y el teléfono o email asociado.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Qué verificamos</h2>
            <p className="mt-3 text-muted-foreground">
              Para proteger a las personas y organizaciones, podemos pedir información adicional para
              validar identidad, titularidad del dato o relación con el tenant que recibió la conversación.
              Si el dato pertenece a un cliente de Chatboc.ar, coordinamos la solicitud con ese responsable.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Plazos y alcance</h2>
            <p className="mt-3 text-muted-foreground">
              Procesamos las solicitudes en un plazo razonable según complejidad, normativa aplicable y
              obligaciones de conservación. Algunos registros pueden mantenerse bloqueados o minimizados
              cuando sean necesarios para seguridad, auditoría, prevención de fraude o cumplimiento legal.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Datos de terceros</h2>
            <p className="mt-3 text-muted-foreground">
              Si una conversación o archivo incluye datos de otra persona, podemos limitar la entrega o
              eliminación hasta confirmar autorización suficiente y evitar afectar derechos de terceros.
            </p>
          </section>
        </div>

        <nav aria-label="Otras páginas legales" className="mt-12 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <a className="inline-flex min-h-11 items-center text-primary underline underline-offset-4" href="/privacidad">
            Política de privacidad
          </a>
          <a className="inline-flex min-h-11 items-center text-primary underline underline-offset-4" href="/terminos">
            Términos y condiciones
          </a>
          <a className="inline-flex min-h-11 items-center text-foreground/80 underline underline-offset-4" href="/">
            Volver al inicio
          </a>
        </nav>
      </section>
    </div>
  );
}
