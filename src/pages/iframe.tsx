import "../index.css";
import { createRoot } from 'react-dom/client';
import React, { Suspense } from "react";
import ErrorBoundary from '@/components/ErrorBoundary';
import IframePage from "./IframePage";
import { registerExtensionNoiseFilters } from "@/utils/registerExtensionNoiseFilters";

registerExtensionNoiseFilters();

// /iframe/asistente/<organización>: the published assistant embedded in a page of the
// organization's site. Everything else under /iframe keeps the floating chat widget.
const EMBED_PATH = /^\/iframe\/asistente\/([a-z0-9][a-z0-9-]{0,79})\/?$/;
const embedded = window.location.pathname.match(EMBED_PATH);
const EmbeddedAssistantPage = React.lazy(() => import('./EmbeddedAssistantPage'));
// /iframe/ejemplo/<organización>: generic example site with both integrations, for demos.
const DEMO_PATH = /^\/iframe\/ejemplo\/([a-z0-9][a-z0-9-]{0,79})\/?$/;
const demo = window.location.pathname.match(DEMO_PATH);
const EmbedDemoSitePage = React.lazy(() => import('./EmbedDemoSitePage'));

const container = document.getElementById('root')!;
createRoot(container).render(
    <ErrorBoundary>
        {embedded
            ? <Suspense fallback={null}><EmbeddedAssistantPage tenantSlug={embedded[1]} /></Suspense>
            : demo
                ? <Suspense fallback={null}><EmbedDemoSitePage tenantSlug={demo[1]} /></Suspense>
                : <IframePage />}
    </ErrorBoundary>
);
