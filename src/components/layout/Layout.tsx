import SeguimientoDemo from '@/pages/demos/SeguimientoDemo';
import React, { useLayoutEffect } from 'react';
import { Outlet, useLocation, useSearchParams } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';
import ScrollToTopButton from '../ui/ScrollToTopButton';
import DemoModeBanner from './DemoModeBanner';
import { useTenant } from '@/context/TenantContext';
import { isNeighbourPagePath, isTenantShellManagedPath, isTenantStorefrontPath } from '@/utils/pageTitles';
import { DentroDelPrincipal } from '@/components/layout/ContenidoPrincipal';

const Layout = () => {
  const location = useLocation();
  const { hostBinding } = useTenant();
  const [searchParams] = useSearchParams();
  const isEmbed = searchParams.get('mode') === 'embed';
  const profileTab = searchParams.get('tab');
  const normalizedPath = location.pathname.replace(/\/+$/, '') || '/';
  const isProfileTicketWorkspace =
    normalizedPath === '/perfil' &&
    profileTab === 'tickets';
  const isTenantTicketWorkspace =
    /^\/t\/[^/]+\/(?:reclamos|tickets|inbox)$/i.test(normalizedPath);
  const isTicketWorkspace = isProfileTicketWorkspace || isTenantTicketWorkspace;
  const isProfileCrmWorkspace =
    normalizedPath === '/perfil' &&
    profileTab === 'usuarios';
  const isViewportWorkspace = isTicketWorkspace || isProfileCrmWorkspace;
  const isProfileAnalyticsWorkspace =
    normalizedPath === '/perfil' &&
    profileTab === 'analytics';
  const isProfileWorkspace = normalizedPath === '/perfil';
  const isPlatformWorkspace = normalizedPath === '/superadmin' || normalizedPath === '/admin/tenants';
  // Work screens of the panel: whoever is managing does not need the site's plans and links under every list.
  const isPanelScreen = /^(?:\/[^/]+|\/t\/[^/]+)?\/(?:perfil|admin|empleados|implementacion|integracion|analytics|estadisticas|usuarios|pedidos|tickets|chat-en-vivo|municipal|logs)(?:\/|$)/i.test(normalizedPath);
  const isPublicSurveyExperience = /^\/e\/[^/]+$/i.test(normalizedPath);
  const isDemoExperience = normalizedPath === '/demo';
  const isLandingExperience = normalizedPath === '/' && !hostBinding;
  // Product pages that paint their own background from edge to edge.
  // What a neighbour opens (portal, council, accounts, news) paints its own header: it goes from edge to edge too.
  // Following a claim is a neighbour's errand too: no sales bar above it and no plans under it. On an office's own
  // address the bar already carries its name, so it stays.
  const isClaimTracking = !hostBinding && /^\/(?:ticket(?:\/[^/]+)?|chat\/[^/]+)$/i.test(normalizedPath);
  const isNeighbourPortal = isNeighbourPagePath(normalizedPath) || isClaimTracking;
  const isFullBleedPage = isNeighbourPortal || (!hostBinding && ['/comunidades', '/comunidades/probar', '/municipios/probar', '/comercios/probar', '/colegios/probar'].includes(normalizedPath));
  const isTenantPublicPortal = isTenantShellManagedPath(location.pathname) ||
    Boolean(hostBinding && normalizedPath === '/');
  const isFocusedPublicExperience = isDemoExperience || isPublicSurveyExperience;
  const isFooterlessWorkspace = isTicketWorkspace || isProfileWorkspace || isPlatformWorkspace || isFocusedPublicExperience;

  // Public navigation should land immediately at the top of the new screen.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [location.pathname, location.search]);

  useLayoutEffect(() => {
    if (!isViewportWorkspace) return;

    const rootStyle = document.documentElement.style;
    const bodyStyle = document.body.style;
    const previousStyles = {
      rootOverflow: rootStyle.overflow,
      rootOverscrollBehavior: rootStyle.overscrollBehavior,
      bodyOverflow: bodyStyle.overflow,
      bodyOverscrollBehavior: bodyStyle.overscrollBehavior,
      bodyPaddingBottom: bodyStyle.paddingBottom,
    };

    rootStyle.overflow = 'hidden';
    rootStyle.overscrollBehavior = 'none';
    bodyStyle.overflow = 'hidden';
    bodyStyle.overscrollBehavior = 'none';
    bodyStyle.paddingBottom = '0px';

    return () => {
      rootStyle.overflow = previousStyles.rootOverflow;
      rootStyle.overscrollBehavior = previousStyles.rootOverscrollBehavior;
      bodyStyle.overflow = previousStyles.bodyOverflow;
      bodyStyle.overscrollBehavior = previousStyles.bodyOverscrollBehavior;
      bodyStyle.paddingBottom = previousStyles.bodyPaddingBottom;
    };
  }, [isViewportWorkspace]);

  if (isEmbed) {
    return (
      <div className="flex flex-col min-h-screen bg-transparent">
        <main id="main-content" tabIndex={-1} className="flex-1 w-full">
          <DentroDelPrincipal><Outlet /></DentroDelPrincipal>
        </main>
      </div>
    );
  }

  return (
    <div
      className={
        isViewportWorkspace
          ? 'flex h-dvh min-h-0 w-full flex-col overflow-hidden bg-background text-foreground transition-colors duration-300'
          : 'flex min-h-screen flex-col bg-background text-foreground transition-colors duration-300'
      }
      data-workspace-shell={isTicketWorkspace ? 'tickets' : isProfileCrmWorkspace ? 'crm' : undefined}
    >
      {/* El enlace «Saltar al contenido principal» lo aporta AppAccessibility para toda la app. */}
      {isViewportWorkspace ? (
        <style data-ticket-workspace-chrome>
          {'[data-workspace-shell] ~ .chatboc-container[data-mode="standalone"] { display: none !important; }'}
        </style>
      ) : null}
      {/* These workspaces scroll inside main, so reserve the navbar's actual height in the flex shell. */}
      {/* A neighbour's portal carries the administration's name and colour, not the platform's sales bar. */}
      {!isFocusedPublicExperience && !isNeighbourPortal ? <Navbar inFlow={isViewportWorkspace} /> : null}
      {isViewportWorkspace ? (
        <div className="shrink-0">
          <DemoModeBanner />
        </div>
      ) : null}
      <main
        id="main-content"
        tabIndex={-1}
        className={
          isViewportWorkspace
            ? 'flex min-h-0 w-full flex-1 overflow-hidden'
            : isPlatformWorkspace
              ? 'mx-auto w-full min-w-0 max-w-[100rem] flex-1 px-3 pb-8 pt-20 sm:px-6 lg:px-8'
            : isProfileAnalyticsWorkspace
              ? 'flex-1 w-full pt-14'
              : isDemoExperience
                ? 'mx-auto w-full max-w-[96rem] flex-1 px-4 py-3 sm:py-5 md:px-8 xl:px-12'
              : isPublicSurveyExperience
                ? 'mx-auto w-full max-w-[96rem] flex-1 px-4 py-3 sm:py-5 md:px-8 xl:px-12'
              : isNeighbourPortal
                ? 'w-full flex-1'
              : isFullBleedPage
                ? 'w-full flex-1 pt-[3.8rem]'
              : isLandingExperience
                ? 'w-full flex-1 pt-20'
              : isTenantStorefrontPath(location.pathname)
                ? 'flex-1 pt-[4.75rem] px-4 sm:px-6 md:px-8 lg:px-16 max-w-7xl mx-auto w-full'
              : 'flex-1 pt-20 px-4 sm:px-6 md:px-8 lg:px-16 max-w-7xl mx-auto w-full'
        }
      >
        {/* Inside main, below the fixed navbar: before it, the notice sat hidden
            behind the bar and only showed up as unexplained empty space. */}
        {!hostBinding && !isViewportWorkspace && !isFocusedPublicExperience ? (
          <div className={`mb-3 overflow-hidden rounded-lg${isFullBleedPage ? ' empty:hidden' : ''}`}><DemoModeBanner /></div>
        ) : null}
        <DentroDelPrincipal><Outlet /></DentroDelPrincipal>
        {isFullBleedPage && normalizedPath.endsWith('/probar') ? <SeguimientoDemo key={normalizedPath} /> : null}
      </main>
      {!isFooterlessWorkspace ? (
        <>
          {/* The organization's pages keep the content clear: no floating tab. */}
          {/* Restored on the portal with its label: the NVDA review missed «Volver arriba» (TDF, 9/12). */}
          <ScrollToTopButton showLabel={isTenantPublicPortal} />
          {isNeighbourPortal || isPanelScreen ? null : <Footer />}
        </>
      ) : null}
    </div>
  );
};

export default Layout;
