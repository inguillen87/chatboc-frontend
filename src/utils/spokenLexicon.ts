/**
 * How the read-aloud voice should say a few local words (same list as the
 * server's services/spoken_lexicon.py). From TDF's screen-reader review: the
 * voice stressed «Tolhuin» wrong and spelled out «UATID» and «CUD». Only the
 * text sent to speech changes; pictograms are dropped so their names aren't read.
 */
const SPOKEN_FORMS: Record<string, string> = {
  Tolhuin: 'Tolhuín',
  TOLHUIN: 'Tolhuín',
  UATID: 'Uatid',
  CUD: 'Cud',
};

const WORDS = new RegExp(
  `(?<![\\p{L}\\p{N}_-])(${Object.keys(SPOKEN_FORMS).sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}\\p{N}_-])`,
  'gu',
);
const PICTOGRAMS = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}]+/gu;

export function spokenText(text: string): string {
  return text
    .replace(PICTOGRAMS, '')
    .replace(WORDS, (word) => SPOKEN_FORMS[word] ?? word)
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
