import { next, rewrite } from '@vercel/functions';

import { respuestaPreviaDemo } from './src/demoLinks.js';
import { tenantPreviewResponse } from './src/tenantLinkPreview.js';
import { resolveFaroTdfDestination } from './src/vercelFaroRouting.js';

export default async function middleware(request: Request) {
  if (new URL(request.url).pathname !== '/') return (await respuestaPreviaDemo(request)) ?? next();
  const destination = resolveFaroTdfDestination(request.url);
  if (destination) return rewrite(destination);
  return (await tenantPreviewResponse(request)) ?? next();
}

export const config = {
  matcher: ['/', '/municipios/probar', '/comunidades/probar', '/comercios/probar', '/colegios/probar'],
};
