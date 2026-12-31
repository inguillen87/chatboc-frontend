import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

import { ViewState } from './ViewState';

afterEach(cleanup);

describe('ViewState', () => {
  it('announces a load without interrupting and marks the region as busy', () => {
    render(<ViewState announce status="loading" title="Validando acceso" />);
    const region = screen.getByRole('status');
    expect(region.getAttribute('aria-busy')).toBe('true');
    expect(region.textContent).toContain('Validando acceso');
  });

  it.each(['error', 'denied', 'offline'] as const)('announces %s right away', (status) => {
    render(<ViewState announce status={status} />);
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it.each(['empty', 'stale', 'partial'] as const)('does not announce %s: it is content, not news', (status) => {
    render(<ViewState announce status={status} />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it.each(['loading', 'error', 'denied', 'offline'] as const)(
    'stays silent for %s unless asked: many screens already wrap it in their own notice',
    (status) => {
      const { container } = render(<ViewState status={status} />);
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.queryByRole('status')).toBeNull();
      expect(container.querySelector('[aria-busy]')).toBeNull();
    },
  );

  it('is a section title by default and the page title when it fills the screen', () => {
    const { unmount } = render(<ViewState status="empty" title="Sin reclamos" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Sin reclamos' })).toBeTruthy();
    unmount();
    render(<ViewState headingLevel={1} status="denied" title="Esta cuenta no corresponde a este espacio" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Esta cuenta no corresponde a este espacio' })).toBeTruthy();
  });

  it('keeps the icon out of what a screen reader says', () => {
    const { container } = render(<ViewState status="error" />);
    expect(container.querySelector('[aria-hidden="true"]')).toBeTruthy();
  });
});
