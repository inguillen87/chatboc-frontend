// src/utils/tipoChat.ts
import { safeLocalStorage } from '@/utils/safeLocalStorage';
import { esRubroPublico, normalizeRubro } from './chatEndpoints'; // Importar normalizeRubro
import { APP_TARGET } from '@/config';

const shouldLogTipoChatWarnings = () => {
  const metaEnv = typeof import.meta !== 'undefined' ? (import.meta as any)?.env : undefined;
  return Boolean(metaEnv?.DEV || metaEnv?.MODE === 'development');
};

export function parseRubro(raw: any): string | null {
  if (!raw) return null;
  let rubroStr: string | null = null;
  if (typeof raw === 'string') {
    rubroStr = raw;
  } else if (typeof raw === 'object') {
    rubroStr = raw.clave || raw.nombre || null;
  }
  if (!rubroStr) return null;
  return normalizeRubro(rubroStr); // Usar la normalizeRubro de chatEndpoints para consistencia
}

export function getCurrentRubro(): string | null {
  try {
    const selected = safeLocalStorage.getItem('rubroSeleccionado');
    if (selected) return parseRubro(selected); // Usar parseRubro para normalizar
    const stored = safeLocalStorage.getItem('user');
    if (stored) {
      const user = JSON.parse(stored);
      return parseRubro(user?.rubro);
    }
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Devuelve el tipo de chat actual basándose en el usuario guardado.
 * Si no hay usuario o no se puede determinar, usa 'pyme' como default para demos.
 */
export function getCurrentTipoChat(): 'pyme' | 'municipio' {
  try {
    const storedUser = safeLocalStorage.getItem('user');
    if (storedUser) {
      const parsed = JSON.parse(storedUser);
      const storedTipo = parsed?.tipo_chat;
      if (storedTipo === 'pyme' || storedTipo === 'municipio') {
        return storedTipo;
      }
    }
  } catch {
    /* ignore malformed stored user */
  }

  const rubro = getCurrentRubro();
  if (rubro) {
    return esRubroPublico(rubro) ? 'municipio' : 'pyme';
  }

  // Si no hay rubro (ej. demo anónima sin rubro pre-seleccionado),
  // por defecto debería ser 'pyme' para las demos generales.
  // Tu APP_TARGET en src/config.ts debería ser 'pyme' si esa es la configuración por defecto de la app.
  // Si el APP_TARGET es 'municipio', entonces el fallback seguirá siendo 'municipio' aquí.
  // Ajusta esto según el default deseado.
  return APP_TARGET;
}

/**
 * Asegura que el tipo de chat coincida con el rubro proporcionado.
 * Si hay discrepancia, se ajusta al valor correcto y se muestra una
 * advertencia en consola. No lanza errores para evitar romper la UX.
 */
export function enforceTipoChatForRubro(
  tipoChat: 'pyme' | 'municipio',
  rubro?: string | null
): 'pyme' | 'municipio' {
  const rubroStr = parseRubro(rubro);
  if (rubroStr) {
    const isPublico = esRubroPublico(rubroStr);
    if (isPublico && tipoChat === 'pyme') {
      if (shouldLogTipoChatWarnings()) {
        console.warn(`Discrepancia: tipoChat 'pyme' con rubro público '${rubroStr}'. Forzando a 'municipio'.`);
      }
      return 'municipio';
    }
    if (!isPublico && tipoChat === 'municipio') {
      if (shouldLogTipoChatWarnings()) {
        console.warn(`Discrepancia: tipoChat 'municipio' con rubro no público '${rubroStr}'. Forzando a 'pyme'.`);
      }
      return 'pyme';
    }
  }
  return tipoChat;
}

/**
 * Kind of organization of a signed-in session. When the service says «municipio» twice — in the account and in the
 * verified organization — a category such as «General» or «Discapacidad» does not turn a government into a shop: its
 * team was seeing orders and sales that are not theirs.
 */
export function tipoDeLaSesion(
  datos: { tipo_chat?: unknown; organization_workspace?: unknown },
  rubro?: string | null,
): 'pyme' | 'municipio' | undefined {
  if (!datos.tipo_chat) return undefined;
  const tipo = datos.tipo_chat as 'pyme' | 'municipio';
  const organizacion = datos.organization_workspace as { organization_type?: unknown } | null | undefined;
  if (tipo === 'municipio' && organizacion?.organization_type === 'municipio') return 'municipio';
  return enforceTipoChatForRubro(tipo, rubro);
}
