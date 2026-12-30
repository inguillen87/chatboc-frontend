import { usePrivateWorkspacePresentation } from "@/hooks/usePrivateWorkspacePresentation";
import { PrivateWorkspaceFooter } from "@/components/brand/PrivateWorkspaceBrand";

import { useState } from "react";
import { useTenant } from "@/context/TenantContext";
import { Link, useLocation } from "react-router-dom";
import {
  Copy,
  Download,
  ExternalLink,
  Facebook,
  Instagram,
  Linkedin,
  Twitter,
} from "lucide-react";
import { useScrollToSection } from "@/hooks/useScrollToSection";

const afipDataFiscalHref = "https://qr.afip.gob.ar/?qr=hNBOkNhlJyhWrlnUph25jQ,,";
const afipDataFiscalImage = "https://www.afip.gob.ar/images/f960/DATAWEB.jpg";
const mipymeCertificateHref = "/certificados/certificado-mipyme-intellitech.pdf";

// Each link is a comfortable target: 44 px tall on phones, 36 px on larger screens (WCAG 2.5.8).
const linkFocusClass =
  "inline-block rounded-[4px] py-3 transition-colors sm:py-2 motion-reduce:transition-none hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const MarketingFooter = () => {
  const scrollToSection = useScrollToSection();
  const [copied, setCopied] = useState(false);
  const email = "info@chatboc.ar";
  const year = new Date().getFullYear();

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(email);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <footer className="border-t border-border bg-muted/20 py-14 text-slate-600 dark:bg-muted/10 dark:text-muted-foreground">
      <div className="container mx-auto px-4">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.35fr_0.85fr_1fr_0.9fr]">
            <div>
              <h3 className="chatboc-display text-xl font-bold text-foreground">Chatboc</h3>
              <p className="mt-3 max-w-xs text-sm leading-6">
                Atención, ventas y seguimiento en web y WhatsApp con la identidad de tu organización.
              </p>
              <div className="-ml-3 mt-3 flex items-center">
                <a
                  href="https://www.facebook.com/chatboc"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className={`inline-flex h-11 w-11 items-center justify-center ${linkFocusClass}`}
                >
                  <Facebook className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href="https://www.twitter.com/chatboc.ar"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Twitter"
                  className={`inline-flex h-11 w-11 items-center justify-center ${linkFocusClass}`}
                >
                  <Twitter className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href="https://www.instagram.com/chatboc.ar"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className={`inline-flex h-11 w-11 items-center justify-center ${linkFocusClass}`}
                >
                  <Instagram className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href="https://www.linkedin.com/company/chatboc"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn"
                  className={`inline-flex h-11 w-11 items-center justify-center ${linkFocusClass}`}
                >
                  <Linkedin className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-foreground">Producto</h3>
              <ul className="mt-1 text-sm">
                <li>
                  <button
                    type="button"
                    className={`m-0 cursor-pointer border-none bg-transparent px-0 text-left ${linkFocusClass}`}
                    onClick={() => scrollToSection("solucion")}
                  >
                    Qué hace
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className={`m-0 cursor-pointer border-none bg-transparent px-0 text-left ${linkFocusClass}`}
                    onClick={() => scrollToSection("precios")}
                  >
                    Planes
                  </button>
                </li>
                <li>
                  <Link to="/comunidades" className={linkFocusClass}>
                    Comunidades (consorcios, barrios y clubes)
                  </Link>
                </li>
                <li>
                  <Link to="/demo" className={linkFocusClass}>
                    Probar demo
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-foreground">Recursos</h3>
              <ul className="mt-1 text-sm">
                <li>
                  <Link to="/faqs" className={linkFocusClass}>
                    Centro de ayuda (FAQs)
                  </Link>
                </li>
                <li>
                  <Link to="/documentacion" className={linkFocusClass}>
                    Guía de uso
                  </Link>
                </li>
                <li>
                  <a
                    href="https://wa.me/5492613168608"
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`underline underline-offset-4 ${linkFocusClass}`}
                    title="Chatear por WhatsApp"
                  >
                    WhatsApp
                  </a>
                </li>
                <li className="flex flex-wrap items-center gap-2">
                  <a
                    href={`mailto:${email}`}
                    className={`underline underline-offset-4 ${linkFocusClass}`}
                    title="Enviar correo"
                  >
                    {email}
                  </a>
                  <button
                    type="button"
                    className={`inline-flex h-11 w-11 items-center justify-center ${linkFocusClass}`}
                    title="Copiar mail"
                    aria-label="Copiar mail"
                    onClick={handleCopyEmail}
                  >
                    <Copy
                      className={`h-3.5 w-3.5 ${copied ? "text-primary" : ""}`}
                      aria-hidden="true"
                    />
                  </button>
                  <span aria-live="polite" className="text-xs font-medium text-foreground">
                    {copied ? "Copiado" : ""}
                  </span>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-foreground">Legal</h3>
              <ul className="mt-1 text-sm">
                <li>
                  <Link to="/privacidad" className={linkFocusClass}>
                    Política de privacidad
                  </Link>
                </li>
                <li>
                  <Link to="/terminos" className={linkFocusClass}>
                    Términos y condiciones
                  </Link>
                </li>
                <li>
                  <Link to="/legal/cookies" className={linkFocusClass}>
                    Política de cookies
                  </Link>
                </li>
                <li>
                  <Link to="/eliminacion-datos" className={linkFocusClass}>
                    Eliminación de datos
                  </Link>
                </li>
                <li>
                  <Link to="/accesibilidad" className={linkFocusClass}>
                    Accesibilidad
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <section aria-label="Credenciales institucionales" className="mt-12 border-t border-border pt-8">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
              <h3 className="text-sm font-semibold text-foreground">Credenciales institucionales</h3>
              <p className="text-xs leading-5">
                Accesos oficiales para revisar información fiscal y descargar el certificado MiPyME.
              </p>
            </div>

            <div className="mt-6 grid gap-8 md:grid-cols-2">
              <div className="flex items-start gap-4">
                <a
                  href={afipDataFiscalHref}
                  target="_F960AFIPInfo"
                  rel="noopener noreferrer"
                  className="shrink-0 rounded-[8px] border border-border bg-white p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  {/* A fixed box: when AFIP's server does not answer, the alternative text must not push the column off a phone screen. */}
                  <img src={afipDataFiscalImage} alt="Data Fiscal AFIP" width={32} height={44} loading="lazy" className="h-11 w-8 overflow-hidden object-contain text-[10px] leading-tight text-slate-700" />
                </a>
                <div className="min-w-0">
                  <p className="text-xs font-medium">Data fiscal</p>
                  <p className="mt-0.5 text-sm font-semibold text-foreground">Formulario F960/D</p>
                  <p className="mt-1 text-xs leading-5">Acceso a la constancia pública fiscal.</p>
                  <a
                    href={afipDataFiscalHref}
                    target="_F960AFIPInfo"
                    rel="noopener noreferrer"
                    className={`mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-primary underline-offset-4 hover:underline ${linkFocusClass}`}
                  >
                    Abrir constancia AFIP
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium">Certificado MiPyME</p>
                <p className="mt-0.5 text-sm font-semibold text-foreground">Respaldo institucional SEPyME</p>
                <p className="text-pretty mt-1 text-xs leading-5">
                  Documento oficial disponible para clientes, socios y validación comercial.
                </p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <a
                    href={mipymeCertificateHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-border bg-background min-h-11 px-3.5 py-1.5 text-sm font-semibold sm:min-h-9 sm:text-xs text-foreground transition-colors motion-reduce:transition-none hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                  >
                    Ver PDF
                  </a>
                  <a
                    href={mipymeCertificateHref}
                    download
                    className="inline-flex items-center gap-1.5 rounded-[8px] bg-foreground min-h-11 px-3.5 py-1.5 text-sm font-semibold sm:min-h-9 sm:text-xs text-background transition-colors motion-reduce:transition-none hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Descargar certificado
                  </a>
                </div>
              </div>
            </div>
          </section>

          <div className="mt-10 border-t border-border pt-6 text-sm">
            <p>© {year} Chatboc. Todos los derechos reservados.</p>
          </div>
        </div>
      </div>
    </footer>
  );
};

/** Pie único de un espacio publicado: el mismo para dominio propio y para /t/<slug>. */
const SpaceFooter = ({ name, home }: { name?: string; home?: string }) => (
  /* Dark band with white text (contrast above 12:1 in both themes): the page ends on a
     clear close, as the accessible directories the TDF team took as reference do. */
  <footer className="mt-10 w-full bg-[#141b26] text-[#e6eaef]" aria-label="Información del espacio">
    {/* Room below the last line: at the end of the page the floating «Accesibilidad» and
        «Volver arriba» buttons rest on the empty band, not on the links (WCAG 2.4.11). */}
    <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-6 pb-24 pt-7 text-base">
      {name && home ? (
        <Link to={home} className="inline-flex min-h-11 items-center rounded-md text-lg font-semibold text-white underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          {name}
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <nav className="flex flex-wrap gap-x-6 gap-y-1" aria-label="Información legal de la plataforma">
          <Link className="inline-flex min-h-11 items-center rounded-md underline underline-offset-4 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" to="/privacidad">
            Privacidad de la plataforma
          </Link>
          <Link className="inline-flex min-h-11 items-center rounded-md underline underline-offset-4 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" to="/terminos">
            Términos de la plataforma
          </Link>
        </nav>
        <span className="text-sm text-[#c5ccd6]">Tecnología Chatboc</span>
      </div>
    </div>
  </footer>
);

const Footer = () => {
  const presentation = usePrivateWorkspacePresentation();
  const { hostBinding, tenant, currentSlug, isLoadingTenant, tenantError } = useTenant();
  const { pathname } = useLocation();
  // Un espacio publicado en /t/<slug> es del organismo, no una página comercial de Chatboc.
  const spaceSlug = /^\/t\/([^/]+)/i.exec(pathname)?.[1]?.toLowerCase();
  if (!hostBinding && !presentation.active && spaceSlug) {
    const same = (value?: string | null) => value?.trim().toLowerCase() === spaceSlug;
    // Solo nombra al organismo con identidad vigente: carga terminada, sin error y slug coincidente.
    const authoritative =
      !isLoadingTenant && !tenantError && same(currentSlug) && same(tenant?.slug) && Boolean(tenant?.nombre?.trim());
    // En carga, error o cambio de organización el pie queda neutral: ni el organismo anterior ni el pie comercial.
    return authoritative && tenant ? <SpaceFooter name={tenant.nombre} home={`/t/${tenant.slug}`} /> : <SpaceFooter />;
  }
  if (hostBinding) return <SpaceFooter name={hostBinding.tenant.nombre} home={hostBinding.paths.home} />;
  return presentation.active ? <PrivateWorkspaceFooter identity={presentation.identity} /> : <MarketingFooter />;
};

export default Footer;
