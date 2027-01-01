import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Progress } from '@/components/ui/progress';
import PieVecino, { useTituloDeComunidad } from '@/pages/vecino/PieVecino';
import { apiFetch } from '@/utils/api';
import { VerComprobantePublico } from '@/pages/CuentasPage';
import { dinero, explicar, periodoTexto, RUBROS, type Comparacion } from '@/pages/admin/comunidades/ComunidadExpensas';

import ContenidoPrincipal from '@/components/layout/ContenidoPrincipal';
import { ZonaDesplazable } from '@/components/ui/zona-desplazable';
interface Consejo {
  comunidad: string; moneda: string;
  cobranza: { emitido: string; cobrado: string; a_cobrar: string; vencido: string; cobranza_pct: string | null; unidades_con_deuda_vencida: number };
  mes: { periodo: string; total: string; vencimiento: string | null; comparacion: Comparacion | null; por_rubro: { rubro: string; importe: string }[];
    gastos: { id?: number; concepto: string; rubro: string; proveedor: string | null; comprobante: string | null; comprobante_url: string | null; con_comprobante?: boolean; importe: string }[] } | null;
  cuentas_token?: string | null;
  historial: { periodo: string; total: string }[];
  reclamos: { abiertos: { asunto: string | null; categoria: string | null; dias_abierto: number | null }[]; abiertos_total: number; resueltos: number };
  avisos: { titulo: string; cuerpo: string }[];
  votaciones: { pregunta: string; estado: string; participacion_pct: string; opciones: { indice: number; texto: string; coeficiente: string }[] }[];
}
const COLORES = ['#2563eb', '#0d9488', '#d97706', '#7c3aed', '#db2777', '#059669', '#ea580c', '#475569', '#0891b2', '#65a30d'];

/** The owners' council page: read-only, reached with a link, with no one's personal data in it. */
export default function ConsejoPage() {
  const { token } = useParams();
  const [consejo, setConsejo] = useState<Consejo | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    apiFetch<{ consejo: Consejo }>(`/api/v1/comunidades/consejo/${encodeURIComponent(token ?? '')}`,
      { skipAuth: true, omitCredentials: true, omitTenant: true, isWidgetRequest: false, omitEntityToken: true, omitChatSessionId: true, cache: 'no-store' })
      .then((data) => setConsejo(data.consejo)).catch(() => setFallo(true));
  }, [token]);

  useTituloDeComunidad(consejo?.comunidad, 'Consejo');
  if (fallo) return <ContenidoPrincipal className="mx-auto max-w-xl px-4 py-16 text-center">
    <h1 className="text-xl font-semibold">Este enlace ya no está disponible</h1>
    <p className="mt-2 text-sm text-muted-foreground">Pedile a la administración un enlace nuevo para el consejo.</p></ContenidoPrincipal>;
  if (!consejo) return <ContenidoPrincipal className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-muted-foreground">Cargando…</ContenidoPrincipal>;

  const m = consejo.moneda;
  const pct = consejo.cobranza.cobranza_pct ? Number(consejo.cobranza.cobranza_pct) : null;
  const rubros = (consejo.mes?.por_rubro ?? []).map((item, index) => ({ nombre: RUBROS[item.rubro] ?? item.rubro, valor: Number(item.importe), color: COLORES[index % COLORES.length] }));
  const tarjeta = 'rounded-xl border border-border bg-card p-5';
  const comprobanteDe = (gasto: NonNullable<Consejo['mes']>['gastos'][number]) => gasto.comprobante_url
    ? <a className="underline" href={gasto.comprobante_url} target="_blank" rel="noopener noreferrer">{gasto.comprobante || 'Ver comprobante'}</a>
    : gasto.con_comprobante && gasto.id && consejo.cuentas_token ? <span className="flex flex-wrap items-center gap-2">{gasto.comprobante}
      <VerComprobantePublico token={consejo.cuentas_token} gastoId={gasto.id} /></span>
    : gasto.comprobante || <span className="text-muted-foreground">Sin cargar</span>;

  return <ContenidoPrincipal className="mx-auto w-full max-w-5xl px-4 py-8">
    <p className="text-sm text-muted-foreground">Consejo de propietarios</p>
    <h1 className="text-2xl font-semibold">{consejo.comunidad}</h1>
    <p className="mt-1 text-sm text-muted-foreground">Información de solo lectura, actualizada al momento de abrir esta página. No incluye datos personales de ningún vecino.</p>

    <div className="mt-6 grid gap-4 lg:grid-cols-5">
      <section aria-label="Cobranza" className={`${tarjeta} lg:col-span-2`}>
        <h2 className="text-sm text-muted-foreground">Cobranza</h2>
        {pct === null ? <p className="mt-2 text-sm">Todavía no se emitieron expensas.</p> : <>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{pct.toLocaleString('es-AR')} %</p>
          <Progress value={Math.min(100, pct)} className="mt-3 h-2" aria-label={`Cobrado: ${pct} por ciento de lo emitido`} />
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-muted-foreground">Cobrado</dt><dd className="font-medium tabular-nums">{dinero(consejo.cobranza.cobrado, m)}</dd></div>
            <div><dt className="text-muted-foreground">A cobrar</dt><dd className="font-medium tabular-nums">{dinero(consejo.cobranza.a_cobrar, m)}</dd></div>
          </dl>
          <p className="mt-3 text-sm text-muted-foreground">{consejo.cobranza.unidades_con_deuda_vencida === 1 ? '1 unidad tiene' : `${consejo.cobranza.unidades_con_deuda_vencida} unidades tienen`} deuda vencida.</p>
        </>}
      </section>

      <section aria-label="Gastos del mes" className={`${tarjeta} lg:col-span-3`}>
        <h2 className="text-sm text-muted-foreground">{consejo.mes ? `Gastos de ${periodoTexto(consejo.mes.periodo).toLowerCase()}` : 'Gastos'}</h2>
        {!consejo.mes ? <p className="mt-2 text-sm">Todavía no hay un mes emitido.</p>
          : <div className="mt-2 grid items-center gap-4 sm:grid-cols-[140px_1fr]">
            <div className="h-[140px]" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><PieChart>
              <Pie data={rubros} dataKey="valor" nameKey="nombre" innerRadius={42} outerRadius={66} paddingAngle={2} strokeWidth={0}>
                {rubros.map((rubro) => <Cell key={rubro.nombre} fill={rubro.color} />)}</Pie>
              <Tooltip formatter={(value: number) => dinero(String(value), m)} /></PieChart></ResponsiveContainer></div>
            <div><p className="text-2xl font-semibold tabular-nums">{dinero(consejo.mes.total, m)}</p>
              {consejo.mes.comparacion && <p className="mt-1 text-sm text-muted-foreground">{explicar(consejo.mes.comparacion, m)}</p>}
              <ul className="mt-2 grid gap-1 text-sm">{rubros.slice(0, 5).map((rubro) => <li key={rubro.nombre} className="flex justify-between gap-3">
                <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: rubro.color }} aria-hidden="true" />{rubro.nombre}</span>
                <span className="tabular-nums text-muted-foreground">{dinero(String(rubro.valor), m)}</span></li>)}</ul></div>
          </div>}
      </section>
    </div>

    {consejo.mes && <section aria-labelledby="consejo-gastos" className={`${tarjeta} mt-4`}>
      <h2 id="consejo-gastos" className="font-semibold">Cada gasto, con su comprobante</h2>
      <ZonaDesplazable className="mt-3 overflow-x-auto"><table className="w-full text-sm">
        <thead className="text-left"><tr className="border-b border-border"><th scope="col" className="py-2 font-semibold">Gasto</th>
          <th scope="col" className="hidden py-2 font-semibold sm:table-cell">Rubro</th><th scope="col" className="hidden py-2 font-semibold sm:table-cell">Comprobante</th>
          <th scope="col" className="py-2 text-right font-semibold">Importe</th></tr></thead>
        <tbody>{consejo.mes.gastos.map((gasto, index) => <tr key={index} className="border-b border-border/60">
          {/* On a phone the category and the receipt go under the expense, so the amount stays on screen. */}
          <td className="py-2 pr-2">{gasto.concepto}{gasto.proveedor ? <span className="block text-muted-foreground">{gasto.proveedor}</span> : null}
            <span className="block text-xs text-muted-foreground sm:hidden">{RUBROS[gasto.rubro] ?? gasto.rubro}</span>
            <span className="block text-xs sm:hidden">{comprobanteDe(gasto)}</span></td>
          <td className="hidden py-2 sm:table-cell">{RUBROS[gasto.rubro] ?? gasto.rubro}</td>
          <td className="hidden py-2 sm:table-cell">{comprobanteDe(gasto)}</td>
          <td className="whitespace-nowrap py-2 text-right align-top tabular-nums sm:align-middle">{dinero(gasto.importe, m)}</td></tr>)}</tbody>
      </table></ZonaDesplazable>
    </section>}

    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <section aria-labelledby="consejo-reclamos" className={tarjeta}>
        <h2 id="consejo-reclamos" className="font-semibold">Reclamos</h2>
        <p className="mt-1 text-sm text-muted-foreground">{consejo.reclamos.abiertos_total} abiertos y {consejo.reclamos.resueltos} resueltos.</p>
        {consejo.reclamos.abiertos.length > 0 && <ul className="mt-2 divide-y divide-border text-sm">{consejo.reclamos.abiertos.map((item, index) => <li key={index} className="py-2">
          <span className="font-medium">{item.asunto || 'Reclamo'}</span>
          <span className="block text-muted-foreground">{item.categoria ?? 'Sin tema'}{item.dias_abierto !== null ? ` · abierto hace ${item.dias_abierto === 0 ? 'menos de un día' : item.dias_abierto === 1 ? '1 día' : `${item.dias_abierto} días`}` : ''}</span></li>)}</ul>}
      </section>
      <section aria-labelledby="consejo-votaciones" className={tarjeta}>
        <h2 id="consejo-votaciones" className="font-semibold">Votaciones y avisos</h2>
        {!consejo.votaciones.length && !consejo.avisos.length && <p className="mt-1 text-sm text-muted-foreground">Sin novedades.</p>}
        <ul className="mt-2 space-y-3 text-sm">{consejo.votaciones.map((item, index) => <li key={index}>
          <p className="font-medium">{item.pregunta} <span className="font-normal text-muted-foreground">({item.estado === 'abierta' ? 'abierta' : 'cerrada'})</span></p>
          <p className="text-muted-foreground">{item.opciones.map((opcion) => `${opcion.texto}: ${Number(opcion.coeficiente).toLocaleString('es-AR')} %`).join(' · ')}. Participó el {Number(item.participacion_pct).toLocaleString('es-AR')} %.</p></li>)}
          {consejo.avisos.map((item, index) => <li key={`a${index}`}><p className="font-medium">{item.titulo}</p><p className="whitespace-pre-line text-muted-foreground">{item.cuerpo}</p></li>)}</ul>
      </section>
    </div>
    <PieVecino className="mt-8" />
  </ContenidoPrincipal>;
}
