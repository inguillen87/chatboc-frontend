import React from 'react';
import { Navigate } from 'react-router-dom';

import { ViewState } from '@/components/app-shell/ViewState';
import { useTenant } from '@/context/TenantContext';
import { buildTenantPath } from '@/utils/tenantPaths';

import ContenidoPrincipal from '@/components/layout/ContenidoPrincipal';
const ChatCRMPage: React.FC = () => {
  const { currentSlug, isLoadingTenant } = useTenant();

  if (isLoadingTenant) {
    return (
      <ContenidoPrincipal className="p-6">
        <ViewState
          status="loading"
          title="Abriendo ChatCRM"
          description="Estamos resolviendo el inbox operativo de tu organización."
        />
      </ContenidoPrincipal>
    );
  }

  const tenantInbox = currentSlug ? buildTenantPath('/inbox', currentSlug) : null;
  const destination = tenantInbox && tenantInbox !== '/inbox'
    ? tenantInbox
    : '/perfil?tab=tickets';

  return <Navigate to={destination} replace />;
};

export default ChatCRMPage;
