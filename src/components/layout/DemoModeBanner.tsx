import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { safeLocalStorage } from '@/utils/safeLocalStorage';
import {
  clearDemoRuntimeStorage,
  clearDemoWhatsappProfileSelection,
  DEMO_MODE_STORAGE_KEY,
} from '@/features/demo/demoStorage';

const DemoModeBanner = () => {
  const [isDemoMode, setIsDemoMode] = useState(false);

  useEffect(() => {
    setIsDemoMode(safeLocalStorage.getItem(DEMO_MODE_STORAGE_KEY) === 'true');
  }, []);

  if (!isDemoMode) return null;

  const handleReset = () => {
    safeLocalStorage.removeItem(DEMO_MODE_STORAGE_KEY);
    clearDemoRuntimeStorage();
    clearDemoWhatsappProfileSelection();
    safeLocalStorage.removeItem('authToken');
    safeLocalStorage.removeItem('tenantId');
    window.location.href = '/login';
  };

  return (
    <div className="w-full bg-amber-100 text-amber-900 border-b border-amber-200 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-200" role="status" aria-label="Modo de demostración">
      <div className="max-w-7xl mx-auto px-4 py-2 flex items-center justify-between gap-3 text-sm">
        <span>Estás en demo</span>
        <Button size="sm" variant="outline" className="min-h-11 border-amber-300 bg-white text-amber-900 hover:bg-amber-50 hover:text-amber-950" onClick={handleReset}>
          Salir de la demo
        </Button>
      </div>
    </div>
  );
};

export default DemoModeBanner;
