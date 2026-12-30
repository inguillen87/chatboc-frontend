/**
 * Demo links that open already set up for one client («/municipios/probar?ciudad=Junín&provincia=…»)
 * and the card WhatsApp shows for them. What travels in the link is plain text, cleaned here: it always
 * reads as a Chatboc demo, never as a page of that organization.
 */
export const DEMOS = {
  '/municipios/probar': { clave: 'ciudad', generico: 'Mirá tu ciudad funcionando', texto: 'Reclamos del WhatsApp al mapa y a la cuadrilla, y cuándo pasa el colectivo.', imagen: '/og/demo-municipios.png' },
  '/comunidades/probar': { clave: 'nombre', generico: 'Mirá tu edificio funcionando', texto: 'Expensas, reclamos y reservas por WhatsApp, y el tablero de la administración.', imagen: '/og/demo-comunidades.png' },
  '/comercios/probar': { clave: 'nombre', generico: 'Mirá tu comercio funcionando', texto: 'Un pedido, del WhatsApp del cliente al mostrador, con el stock al día.', imagen: '/og/demo-comercios.png' },
  '/colegios/probar': { clave: 'nombre', generico: 'Mirá tu colegio funcionando', texto: 'Faltas, certificados y reuniones por WhatsApp, y cada área con lo suyo.', imagen: '/og/demo-colegios.png' },
} as const;
export type RutaDemo = keyof typeof DEMOS;
export const RUTAS_DEMO = Object.keys(DEMOS) as RutaDemo[];

/** Letters, numbers and plain punctuation. No addresses: a dot only ends a word. */
export const textoDemo = (valor: string | null | undefined, max = 60): string => (valor ?? '').normalize('NFC')
  .replace(/[^\p{L}\p{N} .,'º°()&-]/gu, ' ').replace(/\.(?=\S)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();

export function enlaceDemo(ruta: RutaDemo, datos: Record<string, string | number | undefined>, origen = 'https://www.chatboc.ar'): string {
  const query = new URLSearchParams();
  for (const [clave, valor] of Object.entries(datos)) if (valor !== undefined && valor !== '') query.set(clave, String(valor));
  const texto = query.toString(); // not «size»: older iPhones do not have it
  return `${origen}${ruta}${texto ? `?${texto}` : ''}`;
}

const escapar = (valor: string) => valor.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function previaDemo(html: string, url: URL): string | null {
  const demo = DEMOS[url.pathname.replace(/\/+$/, '') as RutaDemo];
  if (!demo) return null;
  const nombre = textoDemo(url.searchParams.get(demo.clave));
  const titulo = escapar(nombre ? `Mirá ${nombre} funcionando` : demo.generico), texto = escapar(`Demo de Chatboc con datos de ejemplo. ${demo.texto}`);
  const imagen = `https://www.chatboc.ar${demo.imagen}`;
  const limpio = html.replace(/<title>[\s\S]*?<\/title>/i, '').replace(/<link\s+rel="canonical"[^>]*>/gi, '')
    .replace(/<meta\s+(?:name|property)="(?:description|og:[^"]*|twitter:[^"]*)"[^>]*>/gi, '');
  const cabeza = [`<title>${titulo} · Chatboc</title>`, `<meta name="description" content="${texto}" />`, `<link rel="canonical" href="https://www.chatboc.ar${url.pathname}" />`,
    '<meta property="og:locale" content="es_AR" />', '<meta property="og:type" content="website" />', '<meta property="og:site_name" content="Chatboc" />',
    `<meta property="og:title" content="${titulo}" />`, `<meta property="og:description" content="${texto}" />`, `<meta property="og:url" content="${escapar(`https://www.chatboc.ar${url.pathname}${url.search}`)}" />`,
    `<meta property="og:image" content="${imagen}" />`, '<meta property="og:image:width" content="1200" />', '<meta property="og:image:height" content="630" />', `<meta property="og:image:alt" content="${escapar(demo.generico)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />', `<meta name="twitter:title" content="${titulo}" />`, `<meta name="twitter:image" content="${imagen}" />`].join('\n    ');
  const resultado = limpio.replace(/<\/head>/i, () => `    ${cabeza}\n  </head>`);
  return resultado === limpio ? null : resultado;
}

const LECTORES = /whatsapp|facebookexternalhit|facebot|twitterbot|linkedinbot|slackbot|telegrambot|discordbot|skypeuripreview|pinterest/i;

/** Only for those who read the page without running it. People always get the normal page. */
export async function respuestaPreviaDemo(request: Request, cargar: typeof fetch = fetch): Promise<Response | null> {
  if (request.method !== 'GET' || !LECTORES.test(request.headers.get('user-agent') ?? '')) return null;
  const url = new URL(request.url);
  try {
    const pagina = await cargar(new URL('/index.html', url), { signal: AbortSignal.timeout(4000) });
    const html = pagina.ok ? previaDemo(await pagina.text(), url) : null;
    return html ? new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }) : null;
  } catch { return null; }
}
