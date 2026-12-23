import { next, rewrite } from '@vercel/functions';

import { tenantPreviewResponse } from './src/tenantLinkPreview.js';
import { resolveFaroTdfDestination } from './src/vercelFaroRouting.js';

export default async function middleware(request: Request) {
  const destination = resolveFaroTdfDestination(request.url);
  if (destination) return rewrite(destination);
  return (await tenantPreviewResponse(request)) ?? next();
}

export const config = {
  matcher: '/',
};
