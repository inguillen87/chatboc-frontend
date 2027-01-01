import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, FilePlus2, FlaskConical } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type {
  SnapshotCreatePayload,
  SnapshotVerificationResult,
  SurveySnapshot,
} from '@/types/encuestas';

interface TransparencyTabProps {
  snapshots?: SurveySnapshot[];
  onCreateSnapshot: (payload: SnapshotCreatePayload) => Promise<void>;
  onSimulateAnchor: (snapshotId: number) => Promise<void>;
  onVerifyResponse: (snapshotId: number, respuestaId: number) => Promise<SnapshotVerificationResult>;
  isCreating?: boolean;
  isPublishing?: boolean;
  isVerifying?: boolean;
}

const toIsoDate = (value: string): string | null => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
};

const snapshotStatus = (snapshot: SurveySnapshot) => {
  if (snapshot.externally_verified) {
    return { label: 'Verificado externamente', className: 'text-emerald-600 dark:text-emerald-300' };
  }
  if (snapshot.is_simulated || snapshot.anchor_status === 'simulated') {
    return { label: 'Simulación local - no publicada', className: 'text-amber-700 dark:text-amber-300' };
  }
  if (snapshot.anchor_status === 'unverified') {
    return { label: 'Referencia externa no verificada', className: 'text-amber-700 dark:text-amber-300' };
  }
  if (snapshot.anchor_status === 'failed') {
    return { label: 'Fallo de evidencia', className: 'text-destructive' };
  }
  return { label: 'Corte Merkle local', className: 'text-muted-foreground' };
};

export const TransparencyTab = ({
  snapshots,
  onCreateSnapshot,
  onSimulateAnchor,
  onVerifyResponse,
  isCreating,
  isPublishing,
  isVerifying,
}: TransparencyTabProps) => {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [snapshotId, setSnapshotId] = useState<number | null>(null);
  const [responseId, setResponseId] = useState('');
  const [verificationResult, setVerificationResult] = useState<SnapshotVerificationResult | null>(null);

  const normalizedSnapshots = useMemo(
    () => (Array.isArray(snapshots) ? snapshots.filter((item) => Number.isFinite(item?.id)) : []),
    [snapshots],
  );
  const snapshotSelectValue = snapshotId ? String(snapshotId) : undefined;
  const parsedFrom = toIsoDate(fromDate);
  const parsedTo = toIsoDate(toDate);
  const validRange = Boolean(parsedFrom && parsedTo && parsedFrom <= parsedTo);

  useEffect(() => {
    setVerificationResult(null);
  }, [snapshotId, responseId]);

  const handleCreateSnapshot = async () => {
    if (!parsedFrom || !parsedTo || parsedFrom > parsedTo) return;
    await onCreateSnapshot({ desde: parsedFrom, hasta: parsedTo });
    setFromDate('');
    setToDate('');
  };

  const handleVerify = () => {
    if (!snapshotId || !responseId) return;
    const numericResponse = Number(responseId);
    if (!Number.isInteger(numericResponse) || numericResponse <= 0) return;
    void onVerifyResponse(snapshotId, numericResponse)
      .then(setVerificationResult)
      .catch(() => setVerificationResult(null));
  };

  return (
    <div className="space-y-6">
      <div className="flex gap-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-200">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-semibold">Evidencia local, no publicación blockchain</p>
          <p>
            Estos cortes permiten comprobar inclusión y consistencia Merkle dentro de Chatboc. No certifican
            resultados ni acreditan una transacción en una red externa.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cortes locales de integridad</CardTitle>
          <CardDescription>
            Elegi un rango completo. El backend calcula un Merkle root sobre las respuestas incluidas.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="snapshot-from">Desde</label>
              <Input
                id="snapshot-from"
                type="datetime-local"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="snapshot-to">Hasta</label>
              <Input
                id="snapshot-to"
                type="datetime-local"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
              />
            </div>
            <Button
              onClick={handleCreateSnapshot}
              disabled={isCreating || !validRange}
              className="inline-flex items-center gap-2"
            >
              <FilePlus2 className="h-4 w-4" /> {isCreating ? 'Creando...' : 'Crear corte local'}
            </Button>
          </div>

          <div className="space-y-3 md:hidden" aria-label="Cortes locales de integridad">
            {normalizedSnapshots.length ? (
              normalizedSnapshots.map((snapshot) => {
                const status = snapshotStatus(snapshot);
                return (
                  <article key={`card-${snapshot.id}`} className="space-y-2 rounded-xl border border-border/70 bg-background p-3.5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground">Snapshot #{snapshot.id}</p>
                        <code className="block truncate text-xs text-muted-foreground" title={snapshot.root_hash}>
                          {snapshot.root_hash}
                        </code>
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums text-foreground">
                        {snapshot.total_respuestas.toLocaleString('es-AR')} resp.
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {new Date(snapshot.desde_at).toLocaleString()} – {new Date(snapshot.hasta_at).toLocaleString()}
                    </p>
                    <div className={`inline-flex items-center gap-1 text-xs ${status.className}`}>
                      {snapshot.is_simulated ? <FlaskConical className="h-4 w-4" aria-hidden="true" /> : <Clock className="h-4 w-4" aria-hidden="true" />}
                      {status.label}
                    </div>
                    {!snapshot.is_simulated && !snapshot.externally_verified ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2"
                        onClick={() => onSimulateAnchor(snapshot.id)}
                        disabled={isPublishing}
                      >
                        <FlaskConical className="h-4 w-4" aria-hidden="true" />
                        {isPublishing ? 'Simulando...' : 'Generar referencia local'}
                      </Button>
                    ) : null}
                  </article>
                );
              })
            ) : (
              <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                Todavía no hay cortes locales de integridad.
              </p>
            )}
          </div>

          <div
            className="hidden overflow-x-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:block"
            tabIndex={0}
            role="region"
            aria-label="Tabla de cortes locales de integridad"
          >
            <table className="min-w-full divide-y divide-border text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2 pr-4">Snapshot</th>
                  <th className="py-2 pr-4">Rango</th>
                  <th className="py-2 pr-4">Estado de evidencia</th>
                  <th className="py-2 pr-4 text-right">Respuestas</th>
                  <th className="py-2 pr-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {normalizedSnapshots.map((snapshot) => {
                  const status = snapshotStatus(snapshot);
                  return (
                    <tr key={snapshot.id} className="border-b border-border/40">
                      <td className="py-2 pr-4">
                        <div className="flex flex-col">
                          <span className="font-medium">Snapshot #{snapshot.id}</span>
                          <code className="max-w-[220px] truncate text-xs text-muted-foreground" title={snapshot.root_hash}>
                            {snapshot.root_hash}
                          </code>
                        </div>
                      </td>
                      <td className="py-2 pr-4 text-xs text-muted-foreground">
                        <div>{new Date(snapshot.desde_at).toLocaleString()}</div>
                        <div>{new Date(snapshot.hasta_at).toLocaleString()}</div>
                      </td>
                      <td className="py-2 pr-4">
                        <div className={`inline-flex items-center gap-1 text-xs ${status.className}`}>
                          {snapshot.is_simulated ? <FlaskConical className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
                          {status.label}
                        </div>
                      </td>
                      <td className="py-2 pr-4 text-right">{snapshot.total_respuestas.toLocaleString('es-AR')}</td>
                      <td className="py-2 pr-4 text-right">
                        {!snapshot.is_simulated && !snapshot.externally_verified && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="inline-flex items-center gap-2"
                            onClick={() => onSimulateAnchor(snapshot.id)}
                            disabled={isPublishing}
                          >
                            <FlaskConical className="h-4 w-4" />
                            {isPublishing ? 'Simulando...' : 'Generar referencia local'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!normalizedSnapshots.length && (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-muted-foreground">
                      Todavía no hay cortes locales de integridad.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Comprobar inclusion local</CardTitle>
          <CardDescription>
            Confirma si una respuesta integra el Merkle root local. No verifica publicación externa.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Snapshot</label>
              {normalizedSnapshots.length ? (
                <Select
                  value={snapshotSelectValue}
                  onValueChange={(value) => setSnapshotId(value ? Number(value) : null)}
                  disabled={isVerifying}
                >
                  <SelectTrigger aria-label="Snapshot">
                    <SelectValue placeholder="Elegí un snapshot" />
                  </SelectTrigger>
                  <SelectContent>
                    {normalizedSnapshots.map((snapshot) => (
                      <SelectItem key={snapshot.id} value={String(snapshot.id)}>
                        Snapshot #{snapshot.id} - {snapshot.total_respuestas} resp.
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input aria-label="Corte para comprobar inclusión" disabled placeholder="Crea un corte para comprobar inclusión" />
              )}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="snapshot-response-id">Respuesta</label>
              <Input
                id="snapshot-response-id"
                type="number"
                min={1}
                value={responseId}
                onChange={(event) => setResponseId(event.target.value)}
                placeholder="ID de respuesta"
              />
            </div>
          </div>
          <Button onClick={handleVerify} disabled={isVerifying || !snapshotId || !responseId}>
            {isVerifying ? 'Comprobando...' : 'Comprobar inclusión local'}
          </Button>
          {verificationResult && (
            <div className="flex gap-2 rounded-md border p-3 text-sm">
              {verificationResult.local_proof_valid ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-300" />
              ) : (
                <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" />
              )}
              <p>
                {verificationResult.local_proof_valid
                  ? `La respuesta #${responseId} esta incluida en este corte local.`
                  : `No se pudo demostrar la inclusión local de la respuesta #${responseId}.`}{' '}
                <strong>No se verificó una publicación externa.</strong>
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
