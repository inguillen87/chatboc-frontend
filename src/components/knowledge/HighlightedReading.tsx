import { useEffect, useRef, useState } from 'react';
import { Highlighter, Square } from 'lucide-react';
import { spokenText } from '@/utils/spokenLexicon';

/**
 * «Leer resaltando»: the device voice reads the answer and the word being read is
 * highlighted, with its sentence softly marked (reading support for dyslexia and
 * attention, like Immersive Reader). It uses the CSS Custom Highlight API, so the
 * page structure a screen reader walks is never changed. Offered only where the
 * browser has both a Spanish-capable voice API and highlights.
 */
type Piece = { node: Text; start: number; end: number };

const WORD = 'chatboc-reading-word';
const SENTENCE = 'chatboc-reading-sentence';

type HighlightRegistry = { set: (name: string, value: unknown) => void; delete: (name: string) => void };
const registry = (): HighlightRegistry | null => {
  const css = (globalThis as { CSS?: { highlights?: HighlightRegistry } }).CSS;
  return css?.highlights && typeof (globalThis as { Highlight?: unknown }).Highlight === 'function' ? css.highlights : null;
};

export const highlightedReadingSupported = () =>
  typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined' && registry() !== null;

/** Text of the element as one string, with where each text node sits in it. */
export function collectText(root: Element): { text: string; pieces: Piece[] } {
  const pieces: Piece[] = [];
  let text = '';
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      const parent = node.parentElement;
      if (!parent || parent.closest('[aria-hidden="true"], button, [hidden]')) return NodeFilter.FILTER_REJECT;
      return node.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (text && !/\s$/.test(text)) text += ' ';
    const start = text.length;
    text += node.data;
    pieces.push({ node, start, end: text.length });
  }
  return { text, pieces };
}

/** Same length as the text, so the voice's positions point at the page: pictograms become spaces. */
export function speakableSameLength(text: string): string {
  return text.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}]/gu, (match) => ' '.repeat(match.length))
    .replace(/\S+/g, (word) => {
      const spoken = spokenText(word);
      return spoken.length === word.length ? spoken : word;
    });
}

function rangeFor(pieces: Piece[], from: number, to: number): Range | null {
  const first = pieces.find((piece) => from >= piece.start && from < piece.end);
  const last = [...pieces].reverse().find((piece) => to > piece.start && to <= piece.end) ?? first;
  if (!first || !last) return null;
  const range = first.node.ownerDocument.createRange();
  range.setStart(first.node, from - first.start);
  range.setEnd(last.node, Math.min(to - last.start, last.node.length));
  return range;
}

function sentenceAround(text: string, index: number): [number, number] {
  const before = text.slice(0, index);
  const start = Math.max(before.lastIndexOf('. '), before.lastIndexOf('\n'), before.lastIndexOf(': ')) + 1;
  const after = text.slice(index).search(/[.!?](\s|$)|\n/);
  const end = after === -1 ? text.length : index + after + 1;
  return [start, end];
}

export function HighlightedReading({ getRoot, label = 'Leer resaltando', stopLabel = 'Detener lectura' }: {
  getRoot: () => Element | null; label?: string; stopLabel?: string;
}) {
  const [reading, setReading] = useState(false);
  const active = useRef(false);

  const clear = () => {
    const highlights = registry();
    highlights?.delete(WORD);
    highlights?.delete(SENTENCE);
  };

  const stop = () => {
    active.current = false;
    window.speechSynthesis?.cancel();
    clear();
    setReading(false);
  };

  useEffect(() => () => { if (active.current) stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!highlightedReadingSupported()) return null;

  const start = () => {
    const root = getRoot();
    if (!root || !registry()) return;
    // A summarized answer is read whole: open «Ver más» first, then read.
    const more = root.querySelector<HTMLButtonElement>('.institutional-text__more[aria-expanded="false"]');
    if (more) {
      more.click();
      window.setTimeout(() => read(root), 0);
      return;
    }
    read(root);
  };

  const read = (root: Element) => {
    const highlights = registry();
    if (!highlights) return;
    const { text, pieces } = collectText(root);
    if (!text.trim()) return;
    const HighlightClass = (globalThis as unknown as { Highlight: new (...ranges: Range[]) => unknown }).Highlight;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(speakableSameLength(text));
    utterance.lang = 'es-AR';
    utterance.rate = 0.95;
    utterance.onboundary = (event) => {
      if (!active.current || event.name !== 'word') return;
      const from = event.charIndex;
      const length = event.charLength || (text.slice(from).match(/^\S+/)?.[0].length ?? 1);
      const word = rangeFor(pieces, from, from + length);
      const [sentenceStart, sentenceEnd] = sentenceAround(text, from);
      const sentence = rangeFor(pieces, sentenceStart, sentenceEnd);
      if (sentence) highlights.set(SENTENCE, new HighlightClass(sentence));
      if (word) {
        highlights.set(WORD, new HighlightClass(word));
        const box = word.getBoundingClientRect?.();
        if (box && (box.top < 80 || box.bottom > window.innerHeight - 80)) {
          window.scrollBy({ top: box.top - window.innerHeight / 3, behavior: 'auto' });
        }
      }
    };
    utterance.onend = () => { if (active.current) stop(); };
    utterance.onerror = () => { if (active.current) stop(); };
    active.current = true;
    setReading(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <button
      type="button"
      className="institutional-answer-actions__button"
      data-action="highlighted-reading"
      aria-pressed={reading}
      onClick={() => (reading ? stop() : start())}
    >
      {reading ? <Square size={17} aria-hidden="true" /> : <Highlighter size={17} aria-hidden="true" />}
      <span>{reading ? stopLabel : label}</span>
    </button>
  );
}
