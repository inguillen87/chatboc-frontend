/**
 * Spoken commands for the public assistant (reduced mobility): when what was
 * dictated is a command, the assistant does it instead of writing it.
 * Only whole, short phrases count, so a real question is never taken for one.
 */
export type VoiceChoice = { code: string; label: string; target: string };
export type VoiceAction =
  | { kind: 'choice'; target: string }
  | { kind: 'home' }
  | { kind: 'ask-again' }
  | { kind: 'read' };

const NUMBER_WORDS: Record<string, string> = {
  cero: '0', uno: '1', una: '1', primera: '1', primero: '1', dos: '2', segunda: '2', segundo: '2',
  tres: '3', tercera: '3', tercero: '3', cuatro: '4', cuarta: '4', cuarto: '4', cinco: '5', quinta: '5', quinto: '5',
  seis: '6', sexta: '6', sexto: '6', siete: '7', septima: '7', septimo: '7', ocho: '8', octava: '8', octavo: '8',
  nueve: '9', novena: '9', noveno: '9', diez: '10',
};
const ASK_AGAIN = new Set(['otra consulta', 'nueva consulta', 'hacer otra consulta', 'quiero hacer otra consulta', 'preguntar otra cosa']);
const HOME = new Set(['inicio', 'volver al inicio', 'ir al inicio', 'todos los temas', 'menu', 'menu principal', 'volver al menu']);
const READ = new Set(['leer', 'escuchar', 'leer respuesta', 'leer la respuesta', 'leeme', 'leemelo', 'leela']);

export function normalizeSpoken(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function voiceCommand(text: string, choices: readonly VoiceChoice[]): VoiceAction | null {
  const words = normalizeSpoken(text);
  if (!words || words.split(' ').length > 6) return null;
  if (ASK_AGAIN.has(words)) return { kind: 'ask-again' };
  if (HOME.has(words)) return { kind: 'home' };
  if (READ.has(words)) return { kind: 'read' };
  const numbered = words.match(/^(?:la |el )?(?:opcion |numero |tema )?(?:la |el )?([0-9]{1,2}|[a-z]+)(?: opcion)?$/);
  if (numbered) {
    const code = /^[0-9]+$/.test(numbered[1]) ? String(Number(numbered[1])) : NUMBER_WORDS[numbered[1]];
    const choice = code === undefined ? undefined : choices.find((item) => item.code === code);
    if (choice) return { kind: 'choice', target: choice.target };
  }
  const named = choices.filter((item) => {
    const label = normalizeSpoken(item.label);
    return label === words || (words.length >= 5 && label.startsWith(words));
  });
  return named.length === 1 ? { kind: 'choice', target: named[0].target } : null;
}
