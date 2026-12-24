import { ApiError, apiFetch } from '@/utils/api';
import { panelReadOptions } from '@/utils/panelReadOptions';

const MENSAJES: Record<string, string> = {
  flow_sin_whatsapp: 'Esta organización todavía no tiene un número de WhatsApp conectado con su cuenta de Meta.',
  flow_sin_permiso_meta: 'Falta el permiso del servidor para administrar formularios en esa cuenta de Meta.',
  flow_meta_rechazo: 'Meta encontró algo para corregir en el formulario. Ya quedó registrado el detalle para ajustarlo.',
  flow_meta_error: 'Meta no respondió. Probá de nuevo en unos minutos.',
  comunidad_ya_tiene_numero: 'Esa comunidad ya tiene un número propio. Liberá ese número primero.',
  numero_no_encontrado: 'Ese número ya no está en la organización.',
  personal_campo_invalido: 'Revisá los datos: el nombre, las fechas y el tipo de novedad.',
  personal_no_encontrado: 'Esa persona ya no figura en el personal.',
  personal_limite: 'Llegaste al máximo de personas para una comunidad.',
  fondo_campo_invalido: 'Revisá los datos: el importe, el detalle y que la fecha no sea futura.',
  fondo_inicial_ya_cargado: 'El saldo al empezar ya está cargado. Si está mal, anulalo y cargalo de nuevo.',
  fondo_insuficiente: 'El fondo no tiene ese dinero según lo cargado. Si falta lo que había al empezar, cargá primero ese saldo.',
  fondo_no_encontrado: 'Ese movimiento ya no está.',
  libro_periodo_invalido: 'Revisá los meses: «desde» no puede ser posterior a «hasta».',
  gestion_campo_invalido: 'Revisá los datos de la gestión.',
  gestion_unidad_no_encontrada: 'Esa unidad no existe en esta comunidad.',
  gestion_compromiso_pasado: 'La fecha del compromiso ya pasó. Elegí una fecha desde hoy.',
  gestion_compromiso_sin_promesa: 'Para cargar un compromiso, elegí «Se comprometió a pagar».',
  pregunta_campo_invalido: 'Completá la pregunta (hasta 200 letras) y la respuesta (hasta 800).',
  pregunta_sin_palabras: 'Escribí la pregunta con palabras, por ejemplo «¿Cuál es el horario de la pileta?».',
  pregunta_limite: 'Ya hay 60 preguntas en esta comunidad. Quitá alguna para agregar otra.',
  pregunta_no_encontrada: 'Esa pregunta ya no está.',
  numero_campo_invalido: 'No se pudo guardar esa elección.',
  comunidades_no_habilitado: 'El módulo Comunidades todavía no está habilitado en la plataforma.',
  comunidades_permiso_requerido: 'Tu usuario no tiene permiso para esta acción.',
  comunidades_organizacion_requerida: 'Entrá con un usuario de la administración para ver sus comunidades.',
  comunidad_nombre_repetido: 'Ya hay una comunidad con ese nombre.',
  comunidad_campo_invalido: 'Revisá los datos: hay un campo vacío o con un valor que no corresponde.',
  comunidad_no_encontrada: 'No encontramos esa comunidad.',
  unidad_codigo_invalido: 'Hay un código de unidad con caracteres que no se aceptan.',
  unidad_codigo_repetido: 'Hay una unidad repetida en la lista.',
  unidad_coeficiente_invalido: 'Hay un coeficiente que no es un porcentaje válido (hasta seis decimales).',
  unidades_coeficiente_supera_100: 'La suma de los coeficientes supera el 100 %. No se guardó ningún cambio.',
  reclamo_campo_invalido: 'Revisá el reclamo: falta el asunto o hay un dato que no corresponde.',
  reclamo_unidad_desconocida: 'Esa unidad no existe en esta comunidad.',
  reclamo_persona_desconocida: 'Esa persona no pertenece a la unidad elegida.',
  reclamo_no_creado: 'No pudimos registrar el reclamo. Probá de nuevo en un momento.',
  aviso_campo_invalido: 'El aviso necesita un título y un texto (hasta 4000 caracteres).',
  aviso_fecha_invalida: 'Elegí un día y una hora que todavía no pasaron, dentro de los próximos tres meses.',
  aviso_no_encontrado: 'No encontramos ese aviso.',
  importe_invalido: 'Escribí un importe mayor que cero, con hasta dos decimales.',
  liquidacion_periodo_invalido: 'Elegí el mes a liquidar.',
  liquidacion_campo_invalido: 'Revisá el período y la fecha de vencimiento.',
  liquidacion_no_encontrada: 'No encontramos ese período.',
  liquidacion_ya_emitida: 'Ese período ya fue emitido y no se puede modificar.',
  liquidacion_sin_gastos: 'Cargá al menos un gasto antes de emitir.',
  liquidacion_coeficientes_incompletos: 'Los coeficientes de las unidades tienen que sumar 100 % para emitir.',
  gasto_campo_invalido: 'Revisá el gasto: falta el concepto o hay un dato que no corresponde.',
  gasto_no_encontrado: 'No encontramos ese gasto.',
  pago_campo_invalido: 'Revisá el pago: la fecha no puede ser futura y el medio tiene que ser uno de la lista.',
  pago_unidad_desconocida: 'Elegí la unidad que paga.',
  pago_no_encontrado: 'No encontramos ese pago.',
  interes_invalido: 'Escribí una tasa entre 0 y 20, con hasta tres decimales.',
  expensa_no_encontrada: 'Esa unidad no tiene expensa en ese período.',
  unidades_lista_invalida: 'Cargá entre 1 y 2000 unidades por vez.',
  personas_lista_invalida: 'Cargá entre 1 y 5000 personas por vez.',
  persona_campo_invalido: 'Hay una persona sin nombre o con un dato que no corresponde.',
  persona_rol_invalido: 'Hay un rol que no reconocemos.',
  persona_unidad_requerida: 'Propietarios, inquilinos y convivientes necesitan una unidad.',
  persona_unidad_desconocida: 'Hay una persona en una unidad que no existe en esta comunidad. Cargá primero la unidad.',
  persona_telefono_invalido: 'Hay un teléfono incompleto: escribilo con código de país.',
  persona_email_invalido: 'Hay un email que no es válido.',
  persona_repetida: 'Hay una persona repetida en la lista (misma unidad, nombre y rol).',
  persona_no_encontrada: 'No encontramos a esa persona.',
  apertura_unidad_desconocida: 'Hay una unidad que no existe en esta comunidad. Cargala primero en «Unidades y vecinos».',
  apertura_unidad_repetida: 'Hay una unidad repetida en la lista.',
  apertura_saldo_invalido: 'Hay un saldo que no es un importe válido.',
  apertura_fecha_invalida: 'Elegí la fecha de corte (no puede ser futura).',
  apertura_cerrada: 'Los saldos de inicio quedaron fijos al emitir el primer período.',
  alta_ya_resuelta: 'Ese pedido ya fue aprobado o rechazado.',
  altas_demasiadas_pendientes: 'Hay demasiados pedidos de alta sin revisar. Resolvé algunos antes de seguir.',
};

export const mensaje = (error: unknown) => {
  const code = error instanceof ApiError ? (error.body as { reason_code?: string } | null)?.reason_code : undefined;
  return (code && MENSAJES[code]) || 'No pudimos completar la operación. Probá de nuevo en un momento.';
};

/** Platform support names the organization in the URL; everyone else works on their own. */
export const organizacion = () => {
  const slug = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('tenant_slug');
  return slug && /^[a-z0-9][a-z0-9-]{0,79}$/.test(slug) ? slug : null;
};
export const ruta = (path: string) => {
  const slug = organizacion();
  // A path may already carry its own query (?fecha=…): add the organization to it.
  return slug ? `${path}${path.includes('?') ? '&' : '?'}tenant_slug=${encodeURIComponent(slug)}` : path;
};

/** Panel session only: no widget tenant, visitor token or chat session travels with these calls. */
export const panel = <T,>(path: string, init: { method?: 'POST' | 'PUT' | 'DELETE'; body?: unknown } = {}) =>
  apiFetch<T>(ruta(path), { ...panelReadOptions(), cache: 'no-store', ...init });

