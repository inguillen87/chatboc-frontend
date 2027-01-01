import React from 'react';

import EducationContractPendingCard from '@/components/education/EducationContractPendingCard';
import EducationFamilyAccessGate from '@/components/education/EducationFamilyAccessGate';
import EducationShell from '@/components/education/EducationShell';

export default function EducationDocumentsPage() {
  return (
    <EducationShell persona="family">
      <EducationFamilyAccessGate>
        <EducationContractPendingCard title="Documentos" mientrasTanto="Pedí el certificado o la constancia por el chat o por WhatsApp de tu colegio. La secretaría te responde en la misma conversación." />
      </EducationFamilyAccessGate>
    </EducationShell>
  );
}
