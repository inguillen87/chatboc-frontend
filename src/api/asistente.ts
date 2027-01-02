import { apiFetch } from '@/utils/api';
import { panelReadOptions } from '@/utils/panelReadOptions';

export interface VozDelAsistente { name: string | null; tone: string | null; length: string | null; notes: string | null }
export interface OpcionDeVoz { id: string; label: string; help: string; example?: string }
export interface AsistenteConfigurado {
  contract_version: 'assistant.voice.v1';
  organization: string;
  can_edit: boolean;
  /** The name is fixed in this organization's own flow. */
  name_fixed: boolean;
  /** It answers with texts reviewed by the team, which tone and length do not touch. */
  fixed_answers: boolean;
  settings: VozDelAsistente;
  tones: OpcionDeVoz[];
  lengths: OpcionDeVoz[];
  note_ideas: string[];
  limits: { name: number; notes: number; question: number };
}
export interface PruebaDeVoz { answer: string | null; reason_code: 'too_many_tries' | 'model_unavailable' | null }

const ruta = (slug: string, extra = '') => `/api/admin/tenants/${encodeURIComponent(slug)}/assistant${extra}`;
const validado = <T extends object>(raw: T | null | undefined): T => {
  if (!raw || (raw as { contract_version?: string }).contract_version !== 'assistant.voice.v1') throw new Error('La respuesta del asistente no pudo validarse.');
  return raw;
};

export const leerAsistente = async (slug: string) => validado(await apiFetch<AsistenteConfigurado>(ruta(slug), panelReadOptions(slug)));

/** Writes go once: repeating a save on its own could undo what another person has just changed. */
const unaVez = (slug: string) => ({ ...panelReadOptions(slug), singleAttempt: true, allowStartupRecovery: false });

export const guardarAsistente = async (slug: string, settings: VozDelAsistente) =>
  validado(await apiFetch<AsistenteConfigurado>(ruta(slug), { ...unaVez(slug), method: 'PUT', body: settings }));

/** Answers one question with the settings given. Saves nothing and nobody receives it. */
export const probarAsistente = async (slug: string, settings: VozDelAsistente, question: string) =>
  validado(await apiFetch<PruebaDeVoz & { contract_version: string }>(ruta(slug, '/try'), { ...unaVez(slug), method: 'POST', body: { settings, question } }));
