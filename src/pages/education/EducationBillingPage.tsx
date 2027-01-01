import React from 'react';
import { Link } from 'react-router-dom';

import EducationContractPendingCard from '@/components/education/EducationContractPendingCard';
import EducationShell from '@/components/education/EducationShell';
import { Button } from '@/components/ui/button';

export default function EducationBillingPage() {
  return (
    <EducationShell persona="staff">
      <EducationContractPendingCard title="Cobranzas" mientrasTanto="Las consultas y los comprobantes que mandan las familias ya llegan a la bandeja, en el área Tesorería." accion={<Button asChild className="min-h-11"><Link to="/educacion/staff/inbox?case_type=cobranza">Ver los pedidos de Tesorería</Link></Button>} />
    </EducationShell>
  );
}
