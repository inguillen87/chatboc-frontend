import React from 'react';

import EducationContractPendingCard from '@/components/education/EducationContractPendingCard';
import EducationFamilyAccessGate from '@/components/education/EducationFamilyAccessGate';
import EducationShell from '@/components/education/EducationShell';

export default function EducationAttendancePage() {
  return (
    <EducationShell persona="family">
      <EducationFamilyAccessGate>
        <EducationContractPendingCard title="Asistencia" mientrasTanto="Para avisar una falta o mandar un certificado, escribile a tu colegio por el chat o por WhatsApp. Podés sacarle una foto al certificado." />
      </EducationFamilyAccessGate>
    </EducationShell>
  );
}
