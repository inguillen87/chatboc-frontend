import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import EducationContractPendingCard from './EducationContractPendingCard';

describe('EducationContractPendingCard', () => {
  afterEach(cleanup);

  it('says the section is not ready and what to do today, without naming how the system is built', () => {
    const { container } = render(<EducationContractPendingCard title="Asistencia" mientrasTanto="Avisá la falta por el chat." accion={<a href="/chat">Ir al chat</a>} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Asistencia: todavía no está disponible acá' })).toBeInTheDocument();
    expect(screen.getByText('Avisá la falta por el chat.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir al chat' })).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/contrato|endpoint|backend|integración|\/api\//i);
  });
});
