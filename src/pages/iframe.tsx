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

const container = document.getElementById('root')!;
createRoot(container).render(
    <ErrorBoundary>
        {embedded
            ? <Suspense fallback={null}><EmbeddedAssistantPage tenantSlug={embedded[1]} /></Suspense>
            : <IframePage />}
    </ErrorBoundary>
);
