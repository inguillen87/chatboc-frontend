import { MemoryRouter } from 'react-router-dom';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/useSurveyAdmin', () => ({ useSurveyAdmin: () => ({ createSurvey: vi.fn(), isSaving: false }) }));
vi.mock('@/components/ui/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/components/surveys/SurveyEditor', () => ({ SurveyEditor: ({ initialDraft }: { initialDraft?: { titulo: string } }) => <output>{initialDraft?.titulo ?? 'vacía'}</output> }));
// A plain selector: what is tested is the page, not the library's menu.
vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children }: { value?: string; onValueChange: (v: string) => void; children: React.ReactNode }) => <select aria-label="Plantilla" value={value ?? ''} onChange={(e) => onValueChange(e.target.value)}><option value="" />{children}</select>,
  SelectTrigger: () => null, SelectValue: () => null,
  SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => <option value={value}>{children}</option>,
}));

import NewSurveyPage from './new';

afterEach(cleanup);

describe('nueva encuesta', () => {
  it('tucks the templates away once one is used, and offers them again without losing the draft', () => {
    render(<MemoryRouter><NewSurveyPage /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1, name: 'Nueva encuesta' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Usar esta plantilla' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Plantilla'), { target: { value: 'agenda-hidrica-2026' } });
    expect(screen.getByText(/\d+ preguntas/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Usar esta plantilla' }));
    expect(screen.getByRole('status')).toHaveTextContent('Consulta sobre agua y sequía en tu ciudad');
    expect(screen.queryByLabelText('Plantilla')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Elegir otra' }));
    expect(screen.getByRole('status')).toHaveTextContent('Consulta sobre agua y sequía en tu ciudad');
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }));
    expect(screen.getByLabelText('Plantilla')).toHaveValue('');
    expect(screen.getByRole('status')).toHaveTextContent('vacía');
  });
});
