import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HighlightedReading, collectText, speakableSameLength } from './HighlightedReading';

class FakeHighlight { ranges: Range[]; constructor(...ranges: Range[]) { this.ranges = ranges; } }
let spoken: (SpeechSynthesisUtterance & { onboundary?: (e: unknown) => void }) | null = null;
const highlights = new Map<string, FakeHighlight>();

beforeEach(() => {
  highlights.clear(); spoken = null;
  vi.stubGlobal('Highlight', FakeHighlight);
  vi.stubGlobal('CSS', { escape: (v: string) => v, highlights: { set: (k: string, v: FakeHighlight) => highlights.set(k, v), delete: (k: string) => highlights.delete(k) } });
  vi.stubGlobal('SpeechSynthesisUtterance', class { text: string; lang = ''; rate = 1; onboundary: unknown; onend: unknown; onerror: unknown; constructor(text: string) { this.text = text; } });
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { cancel: vi.fn(), speak: (u: typeof spoken) => { spoken = u; } } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('«Leer resaltando»', () => {
  it('keeps positions: pictograms become spaces and local words keep their length', () => {
    const text = '🪪 El CUD se hace en Tolhuin.';
    const spokenText = speakableSameLength(text);
    expect(spokenText.length).toBe(text.length);
    expect(spokenText).toContain('Cud');
    expect(spokenText).toContain('Tolhuín');
  });

  it('highlights the word being read and its sentence, and stops', () => {
    render(<><div id="answer"><p>Primero pedí turno. Después llevá el DNI.</p></div>
      <HighlightedReading getRoot={() => document.getElementById('answer')} /></>);
    const { text } = collectText(document.getElementById('answer')!);
    fireEvent.click(screen.getByRole('button', { name: 'Leer resaltando' }));
    expect(screen.getByRole('button', { name: 'Detener lectura' })).toHaveAttribute('aria-pressed', 'true');
    const index = text.indexOf('llevá');
    act(() => { spoken!.onboundary!({ name: 'word', charIndex: index, charLength: 5 }); });
    expect(highlights.get('chatboc-reading-word')!.ranges[0].toString()).toBe('llevá');
    expect(highlights.get('chatboc-reading-sentence')!.ranges[0].toString().trim()).toBe('Después llevá el DNI.');
    fireEvent.click(screen.getByRole('button', { name: 'Detener lectura' }));
    expect(highlights.size).toBe(0);
  });

  it('is not offered without browser support', () => {
    vi.stubGlobal('CSS', { escape: (v: string) => v });
    render(<HighlightedReading getRoot={() => null} />);
    expect(screen.queryByRole('button', { name: 'Leer resaltando' })).not.toBeInTheDocument();
  });
});
