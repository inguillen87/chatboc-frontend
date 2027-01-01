import SectionErrorBoundary from '@/components/errors/SectionErrorBoundary';
import { useTenant } from '@/context/TenantContext';
import { OperationsDashboardPanel } from '@/features/analytics/OperationsDashboardPanel';

export default function EstadisticasPage() {
  const { currentSlug } = useTenant();

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-1 py-3 sm:px-0">
      <SectionErrorBoundary
        title="No pudimos cargar las estadísticas"
        description="Volvé a cargar las estadísticas sin salir del panel."
        resetKeys={[currentSlug]}
        fallbackAction={<a href="/perfil">Volver al panel</a>}
      >
        <OperationsDashboardPanel />
      </SectionErrorBoundary>
    </div>
  );
}
