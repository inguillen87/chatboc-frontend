import { useContext } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { MotionConfigContext } from 'framer-motion';
import { afterEach, describe, expect, it } from 'vitest';

import { AccessibleMotionProvider } from './AccessibleMotionProvider';

const Probe = () => {
  const { reducedMotion } = useContext(MotionConfigContext);
  return <span data-testid="policy">{String(reducedMotion)}</span>;
};

afterEach(() => { cleanup(); document.documentElement.classList.remove('a11y-reduced-motion', 'a11y-still'); });

describe('AccessibleMotionProvider', () => {
  it('defaults to never honouring the system setting without the provider', () => {
    render(<Probe />);
    expect(screen.getByTestId('policy').textContent).toBe('never');
  });

  it('makes descendants follow the system reduce-motion setting', () => {
    render(
      <AccessibleMotionProvider>
        <Probe />
      </AccessibleMotionProvider>,
    );
    expect(screen.getByTestId('policy').textContent).toBe('user');
  });

  it.each(['a11y-reduced-motion', 'a11y-still'])('switches to always, right away, when the site asks for less motion (%s)', async (clase) => {
    render(
      <AccessibleMotionProvider>
        <Probe />
      </AccessibleMotionProvider>,
    );
    expect(screen.getByTestId('policy').textContent).toBe('user');
    // what the accessibility button or an organization's accessibility bar does when the person turns it on
    await act(async () => { document.documentElement.classList.add(clase); await Promise.resolve(); });
    expect(screen.getByTestId('policy').textContent).toBe('always');
    await act(async () => { document.documentElement.classList.remove(clase); await Promise.resolve(); });
    expect(screen.getByTestId('policy').textContent).toBe('user');
  });
});
