// Pictograms for the options, by the emoji the content already uses. Mulberry
// Symbols by Steve Lee, CC BY-SA 4.0 (commercial use allowed with credit;
// ARASAAC is non-commercial, so it is not used). Files are unchanged copies.
export const PICTOGRAM_CREDIT = {
  text: 'Pictogramas: Mulberry Symbols, de Steve Lee (CC BY-SA 4.0)',
  href: 'https://mulberrysymbols.org/',
};

const BY_EMOJI: Record<string, string> = {
  '🤝': 'help', '🤲': 'help',
  '⌂': 'house', '🏠': 'house',
  '🪪': 'certificate',
  '🏛': 'office_block', '🏢': 'office_block',
  '📋': 'pen_and_paper', '📝': 'write', '✍': 'write',
  '💳': 'money', '💵': 'money',
  '📄': 'paper',
  '🩺': 'doctor',
  '🔌': 'plug',
  '💼': 'work',
  '🥫': 'food',
  '📖': 'read', '📚': 'read',
  '🚐': 'bus', '🚌': 'bus', '🚗': 'car',
  '🏫': 'school',
  '⏳': 'wait',
  '💬': 'talk_1', '🗣': 'talk_1',
  '🗓': 'calendar', '📅': 'calendar',
  '🌐': 'internet',
  '💊': 'tablets',
  '📱': 'mobile_phone',
  '♿': 'wheelchair', '🦽': 'wheelchair',
  '🎂': 'birthday_cake',
  '⚽': 'football',
};

/** The pictogram file for an option's emoji, or null when there is none. */
export function pictogramFor(emoji: string | null | undefined): string | null {
  if (!emoji) return null;
  const name = BY_EMOJI[emoji.replace(/️/g, '')];
  return name ? `/pictograms/mulberry/${name}.svg` : null;
}
