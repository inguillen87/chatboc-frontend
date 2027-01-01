import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  RefreshCw,
  Route,
  Save,
  Users,
} from "lucide-react";

import {
  getEmployeeRoutingV2,
  patchEmployeeRoutingScopeV2,
  postEmployeeRoutingAutoAssignV2,
  type EmployeeRoutingEmployee,
  type EmployeeRoutingV2,
} from "@/api/v2/saas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/utils/api";
import {
  readAssignmentTarget,
  readAssignmentPreview,
  requireAssignmentTenant,
  requireConfirmedAutoAssignments,
  type AssignmentPreview,
} from "@/utils/ticketAssignmentSnapshot";

type AnyRecord = Record<string, unknown>;

const asString = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
};

const first = (record: AnyRecord | undefined, keys: string[]) => {
  if (!record) return undefined;
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key];
  }
  return undefined;
};

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const parseCsv = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const toStringList = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(toStringList);
  const single = asString(value);
  return single ? parseCsv(single) : [];
};

const Pill = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-semibold">
    {children}
  </span>
);

const ChipList = ({ items, empty = "--" }: { items?: string[]; empty?: string }) => {
  if (!items?.length) return <span className="text-xs text-muted-foreground">{empty}</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <Pill key={item}>
          {item}
        </Pill>
      ))}
    </div>
  );
};

const AssignmentResultSummary = ({ result }: { result: AnyRecord }) => {
  if (result.error) {
    return <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{asString(result.error)}</p>;
  }

  const items = asArray(result.items);
  const dryRun = Boolean(first(result, ["dry_run", "preview"]));
  const assigned = dryRun
    ? String(items.filter((item) => Boolean((item as AnyRecord)?.suggested_assignee)).length)
    : asString(result.applied_count) || "0";
  const reviewed = String(items.length);

  return (
    <div className="rounded-xl border bg-muted/20 p-3 text-sm">
      <p className="font-semibold">{dryRun ? "Previsualizacion lista" : "Asignacion aplicada"}</p>
      <p className="mt-1 text-muted-foreground">
        {reviewed} casos revisados. {assigned} asignaciones sugeridas o aplicadas.
      </p>
    </div>
  );
};

const readPreviewAssignments = (result: AnyRecord | null) => {
  if (!result || result.error) return [];
  const candidate =
    result.preview ||
    result.items ||
    result.assignments ||
    result.recommendations ||
    result.results ||
    result.matches;
  return asArray(candidate)
    .map((item) => (item && typeof item === "object" ? (item as AnyRecord) : null))
    .filter((item): item is AnyRecord => Boolean(item));
};

interface EmployeeRoutingMatrixProps {
  tenantSlug?: string | null;
}

export default function EmployeeRoutingMatrix({ tenantSlug }: EmployeeRoutingMatrixProps) {
  const [routing, setRouting] = useState<EmployeeRoutingV2 | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeRoutingEmployee | null>(null);
  const [scopeForm, setScopeForm] = useState({
    categorias: "",
    zonas: "",
    channels: "",
    permisos: "",
  });
  const [savingScope, setSavingScope] = useState(false);
  const scopeEditorId = useId();
  const [scopeMessageError, setScopeMessageError] = useState(false);
  const [scopeMessage, setScopeMessage] = useState<string | null>(null);
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignResult, setAssignResult] = useState<AnyRecord | null>(null);
  const [assignmentPreview, setAssignmentPreview] = useState<AssignmentPreview | null>(null);
  const assignmentInFlight = useRef(false);
  const routingVersion = useRef(0);
  const scopeRequestVersion = useRef(0);
  const scopeSaveInFlight = useRef<symbol | null>(null);
  const selectedSlug = tenantSlug?.trim() || "";
  const currentSlug = useRef(selectedSlug);
  currentSlug.current = selectedSlug;
  const previewAssignments = useMemo(() => readPreviewAssignments(assignResult), [assignResult]);
  const canApplyPreview = Boolean(assignmentPreview && assignmentPreview.tenantSlug === selectedSlug);

  const loadRouting = async (preserveAssignmentResult = false) => {
    // A continuation from an older tenant must not invalidate the active load.
    if (selectedSlug !== currentSlug.current) return;
    const version = ++routingVersion.current;
    const slug = selectedSlug;
    setAssignmentPreview(null);
    if (!preserveAssignmentResult) setAssignResult(null);
    setLoading(true);
    setError(null);
    setRouting(null);
    setSelectedEmployee(null);
    setScopeForm({ categorias: "", zonas: "", channels: "", permisos: "" });
    setScopeMessage(null);
    setScopeMessageError(false);
    try {
      const response = await getEmployeeRoutingV2(slug);
      if (version !== routingVersion.current || slug !== currentSlug.current) return;
      setRouting(response);
    } catch (err) {
      if (version !== routingVersion.current || slug !== currentSlug.current) return;
      setError(getErrorMessage(err, "No se pudo cargar la matriz de asignación."));
      setRouting(null);
    } finally {
      if (version === routingVersion.current && slug === currentSlug.current) setLoading(false);
    }
  };

  useEffect(() => {
    ++scopeRequestVersion.current;
    scopeSaveInFlight.current = null;
    setSavingScope(false);
    loadRouting();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSlug]);

  useEffect(() => {
    if (!selectedEmployee) return;
    setScopeMessage(null);
    setScopeMessageError(false);
    setScopeForm({
      categorias: selectedEmployee.scope.categorias.join(", "),
      zonas: selectedEmployee.scope.zonas.join(", "),
      channels: selectedEmployee.scope.channels.join(", "),
      permisos: selectedEmployee.scope.permisos.join(", "),
    });
  }, [selectedEmployee]);

  const dimensionKeys = useMemo(() => Object.keys(routing?.dimensions ?? {}), [routing]);

  const handleSaveScope = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedEmployee || scopeSaveInFlight.current || savingScope || loading || assignmentInFlight.current || !routing?.employees.includes(selectedEmployee)) return;
    const saveToken = Symbol('coverage-save');
    scopeSaveInFlight.current = saveToken;
    const slug = selectedSlug;
    const routingSnapshotVersion = routingVersion.current;
    const requestVersion = ++scopeRequestVersion.current;
    const isCurrent = () => slug === currentSlug.current && requestVersion === scopeRequestVersion.current;
    setAssignmentPreview(null);
    setAssignResult(null);
    setSavingScope(true);
    setScopeMessage(null);
    setScopeMessageError(false);
    try {
      requireAssignmentTenant(routing.raw, slug);
      await patchEmployeeRoutingScopeV2(
        selectedEmployee.id,
        {
          categorias: parseCsv(scopeForm.categorias),
          zonas: parseCsv(scopeForm.zonas),
          channels: parseCsv(scopeForm.channels),
          permisos: parseCsv(scopeForm.permisos),
        },
        slug,
      );
      if (!isCurrent() || routingSnapshotVersion !== routingVersion.current) return;
      setScopeMessage("Cobertura actualizada. Refrescando equipo...");
      await loadRouting();
      if (isCurrent()) setScopeMessage("Cobertura actualizada.");
    } catch (err) {
      if (isCurrent()) setScopeMessageError(true);
      if (isCurrent()) setScopeMessage(getErrorMessage(err, "No se pudo actualizar la cobertura."));
    } finally {
      if (scopeSaveInFlight.current === saveToken) scopeSaveInFlight.current = null;
      if (isCurrent()) setSavingScope(false);
    }
  };

  const handleAutoAssign = async (dryRun: boolean) => {
    if (assignmentInFlight.current || loading || savingScope) return;
    if (!dryRun && !canApplyPreview) return;
    if (!dryRun && typeof window !== "undefined" && !window.confirm("Aplicar la asignacion sugerida por el preview?")) {
      return;
    }
    assignmentInFlight.current = true;
    const version = routingVersion.current;
    const slug = selectedSlug;
    const isCurrent = () => version === routingVersion.current && slug === currentSlug.current;
    const preview = assignmentPreview;
    setAssignmentPreview(null);
    setAssignResult(null);
    setAssignLoading(true);
    try {
      if (dryRun) {
        requireAssignmentTenant(routing?.raw, slug);
        const targets = (routing?.queues.unassigned ?? []).slice(0, 25).map(readAssignmentTarget);
        if (!targets.length) throw new Error("No hay casos verificables sin asignar para previsualizar.");
        const response = await postEmployeeRoutingAutoAssignV2({ dry_run: true, tickets: targets, limit: targets.length }, slug);
        if (!isCurrent()) return;
        const confirmedPreview = readAssignmentPreview(response, slug, targets);
        setAssignmentPreview(confirmedPreview);
        setAssignResult(response as AnyRecord);
      } else if (preview) {
        const payload = { tickets: preview.targets, limit: preview.targets.length };
        // Re-check the exact reviewed set. The apply request never takes targets
        // from a newer routing list or silently expands to newly arrived cases.
        const refreshed = await postEmployeeRoutingAutoAssignV2({ ...payload, dry_run: true }, slug);
        if (!isCurrent()) return;
        if (readAssignmentPreview(refreshed, slug, preview.targets).signature !== preview.signature) {
          throw new Error("La lista o sus sugerencias cambiaron. Volvé a previsualizar antes de aplicar.");
        }
        const response = await postEmployeeRoutingAutoAssignV2({ ...payload, dry_run: false }, slug);
        if (!isCurrent()) return;
        requireConfirmedAutoAssignments(response, preview);
        setAssignResult(response as AnyRecord);
        await loadRouting(true);
      }
    } catch (err) {
      if (isCurrent()) setAssignResult({ error: getErrorMessage(err, "No se pudo ejecutar la asignación.") });
    } finally {
      assignmentInFlight.current = false;
      setAssignLoading(false);
    }
  };

  return (
    <Card className="border-border/60">
      <CardHeader className="gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <CardTitle className="text-base">Equipo y asignación</CardTitle>
          <CardDescription>
            Cobertura por categorías, zonas, channels, permisos y carga de trabajo.
          </CardDescription>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void loadRouting()} disabled={loading || assignLoading || savingScope}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Actualizar
        </Button>
      </CardHeader>
      <CardContent className="space-y-5">
        {error ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-200">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              {error}
            </div>
          </div>
        ) : null}

        <div className="grid gap-3 lg:grid-cols-3">
          <div className="rounded-2xl border border-border/60 p-4">
            <div className="mb-3 flex items-center gap-2 font-semibold">
              <Users className="h-4 w-4 text-primary" />
              Equipo
            </div>
            <p className="text-2xl font-black">{routing?.employees.length ?? (loading ? "--" : 0)}</p>
            <p className="mt-1 text-xs text-muted-foreground">Personas disponibles para asignar casos.</p>
          </div>
          <div className="rounded-2xl border border-border/60 p-4">
            <div className="mb-3 flex items-center gap-2 font-semibold">
              <Route className="h-4 w-4 text-primary" />
              Sin asignar
            </div>
            <p className="text-2xl font-black">{routing?.queues.unassigned_count ?? "--"}</p>
            <p className="mt-1 text-xs text-muted-foreground">Cola operativa actual.</p>
          </div>
          <div className="rounded-2xl border border-border/60 p-4">
            <div className="mb-3 flex items-center gap-2 font-semibold">
              <GitBranch className="h-4 w-4 text-primary" />
              Recomendaciones
            </div>
            <p className="text-2xl font-black">{routing?.recommendations.length ?? "--"}</p>
            <p className="mt-1 text-xs text-muted-foreground">Sugerencias para equilibrar el trabajo.</p>
          </div>
        </div>

        <div className="rounded-2xl border border-border/60 p-4">
          <div className="mb-3 font-semibold">Dimensiones</div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {dimensionKeys.map((key) => (
              <div key={key} className="rounded-xl border bg-muted/20 p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{key}</p>
                <ChipList items={routing?.dimensions[key]} />
              </div>
            ))}
            {!dimensionKeys.length ? (
              <p className="text-sm text-muted-foreground">{loading ? "Cargando dimensiones..." : "Sin dimensiones publicadas."}</p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="overflow-hidden rounded-2xl border border-border/60">
            <div className="overflow-x-auto">
              <div className="min-w-[780px]">
                <div className="grid grid-cols-[minmax(160px,1fr)_1fr_1fr_1fr_96px] gap-3 border-b px-4 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  <span>Empleado</span>
                  <span>Categorías</span>
                  <span>Zonas</span>
                  <span>Channels</span>
                  <span>Carga</span>
                </div>
                <div className="divide-y">
                  {(routing?.employees ?? []).map((employee) => (
                    <button
                      key={employee.id}
                      type="button"
                      onClick={() => setSelectedEmployee(employee)}
                      className="grid w-full grid-cols-[minmax(160px,1fr)_1fr_1fr_1fr_96px] items-start gap-3 px-4 py-3 text-left text-sm transition hover:bg-muted/40"
                    >
                      <span>
                        <span className="block font-semibold">{employee.name}</span>
                        <span className="text-xs text-muted-foreground">#{employee.id}</span>
                      </span>
                      <ChipList items={employee.scope.categorias} />
                      <ChipList items={employee.scope.zonas} />
                      <ChipList items={employee.scope.channels} />
                      <span className="font-semibold">{employee.workload_open ?? "--"}</span>
                    </button>
                  ))}
                  {!routing?.employees.length ? (
                    <div className="px-4 py-8 text-sm text-muted-foreground">
                      {loading ? "Cargando equipo..." : "Sin empleados publicados para asignación."}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border/60 p-4">
            <h3 className="font-semibold">Editor de cobertura</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Elegi que atiende cada persona para equilibrar el trabajo.
            </p>
            {selectedEmployee ? (
              <form className="mt-4 space-y-3" onSubmit={handleSaveScope}>
                <p id={`${scopeEditorId}-help`} className="text-xs text-muted-foreground">
                  Separá los valores con comas. Podés dejar un campo vacío si no corresponde.
                </p>
                {([
                  ['categorias', 'Categorías'], ['zonas', 'Zonas'],
                  ['channels', 'Canales'], ['permisos', 'Permisos'],
                ] as const).map(([key, label]) => (
                  <div key={key} className="space-y-1.5">
                    <Label htmlFor={`${scopeEditorId}-${key}`}>{label}</Label>
                    <Input id={`${scopeEditorId}-${key}`} value={scopeForm[key]}
                      aria-describedby={`${scopeEditorId}-help`}
                      onChange={event => setScopeForm(previous => ({ ...previous, [key]: event.target.value }))} />
                  </div>
                ))}
                <Button type="submit" className="w-full" disabled={savingScope || assignLoading}>
                  <Save className="mr-2 h-4 w-4" />
                  {savingScope ? "Guardando..." : "Guardar cobertura"}
                </Button>
              </form>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                Selecciona un empleado de la matriz.
              </div>
            )}
            <p role={scopeMessageError ? "alert" : "status"} aria-atomic="true" className={scopeMessageError ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{scopeMessage}</p>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <div className="rounded-2xl border border-border/60 p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold">Auto-asignación</div>
                <p className="text-xs text-muted-foreground">Primero revisa el resultado sin aplicar cambios.</p>
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" disabled={assignLoading || loading || savingScope} onClick={() => handleAutoAssign(true)}>
                  Previsualizar
                </Button>
                <Button type="button" size="sm" disabled={assignLoading || loading || savingScope || !canApplyPreview} onClick={() => handleAutoAssign(false)}>
                  Aplicar preview
                </Button>
              </div>
            </div>
            {assignResult ? <AssignmentResultSummary result={assignResult} /> : (
              <p className="text-sm text-muted-foreground">Sin ejecución reciente.</p>
            )}
            {previewAssignments.length ? (
              <div className="mt-3 space-y-2">
                {previewAssignments.slice(0, 6).map((item, index) => {
                  const ticket = item.ticket && typeof item.ticket === "object" ? (item.ticket as AnyRecord) : item;
                  const assignee =
                    item.suggested_assignee && typeof item.suggested_assignee === "object"
                      ? (item.suggested_assignee as AnyRecord)
                      : item.assignee && typeof item.assignee === "object"
                        ? (item.assignee as AnyRecord)
                        : undefined;
                  return (
                    <div key={`${asString(first(ticket, ["id", "ticket_id"])) || index}`} className="rounded-xl border bg-background p-3 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold">
                            {asString(first(ticket, ["source_model", "type", "model"])) || "Caso"} #
                            {asString(first(ticket, ["id", "ticket_id", "nro_ticket"])) || index + 1}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {asString(first(assignee, ["name", "nombre", "display_name", "email"])) || "sin empleado sugerido"}
                          </p>
                        </div>
                        <Pill>{asString(first(item, ["score", "confidence"])) || "--"}</Pill>
                      </div>
                      <div className="mt-2">
                        <ChipList items={toStringList(first(item, ["reasons", "reason_codes"]))} empty="sin razones disponibles" />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>

          <div className="rounded-2xl border border-border/60 p-4">
            <div className="mb-3 font-semibold">Mejor empleado sugerido</div>
            <div className="space-y-3">
              {(routing?.recommendations ?? []).slice(0, 4).map((item) => (
                <div key={item.id} className="rounded-xl border bg-background p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {asString(first(item.ticket, ["source_model", "type"])) || "Caso"} #
                        {asString(first(item.ticket, ["id", "ticket_id"])) || "--"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {asString(first(item.suggested_assignee, ["name", "nombre", "display_name"])) || "sin sugerencia"}
                      </p>
                    </div>
                    <Pill>{item.score ?? "--"}</Pill>
                  </div>
                  <div className="mt-2">
                    <ChipList items={item.reasons} empty="sin razones disponibles" />
                  </div>
                </div>
              ))}
              {!routing?.recommendations.length ? (
                <p className="text-sm text-muted-foreground">Sin recomendaciones disponibles.</p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border/60 p-4">
          <div className="mb-3 flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            Cola sin asignar
          </div>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {(routing?.queues.unassigned ?? []).slice(0, 6).map((item, index) => (
              <div key={`${asString(first(item, ["id", "ticket_id"])) || index}`} className="rounded-xl border p-3 text-sm">
                <div className="font-semibold">
                  {asString(first(item, ["title", "label", "categoria", "category"])) || `Item ${index + 1}`}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {asString(first(item, ["channel", "canal", "status", "estado"])) || "sin datos"}
                </div>
              </div>
            ))}
            {!routing?.queues.unassigned.length ? (
              <p className="text-sm text-muted-foreground">No hay casos sin asignar.</p>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
