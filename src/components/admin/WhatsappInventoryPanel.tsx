import React, { useId, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tenant } from '@/types/superAdmin';
import { WhatsappExternalNumberPayload, WhatsappNumberCreatePayload, WhatsappNumberInventoryItem, WhatsappNumberStatus } from '@/types/whatsapp';

export interface WhatsappInventoryPanelProps {
  numbers: WhatsappNumberInventoryItem[];
  tenants: Tenant[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onReserve: (payload: { number_id: string | number; tenant_slug?: string | null }) => void;
  onRelease: (payload: { number_id: string | number }) => void;
  onAssign: (payload: { number_id: string | number; tenant_slug: string }) => void;
  onCreateNumber: (payload: WhatsappNumberCreatePayload) => void;
  onRegisterExternal: (payload: WhatsappExternalNumberPayload) => void;
  /** Show only the list or only the forms. What was typed stays when going from one to the other. */
  parte?: 'lista' | 'alta';
}

const STATUS_LABELS: Record<WhatsappNumberStatus, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  available: { label: 'Disponible', variant: 'secondary' },
  reserved: { label: 'Reservado', variant: 'outline' },
  assigned: { label: 'Asignado', variant: 'default' },
  verified: { label: 'Verificación declarada', variant: 'secondary' },
  disabled: { label: 'Deshabilitado', variant: 'destructive' },
};

const buildZoneLabel = (entry: WhatsappNumberInventoryItem) => {
  const parts = [entry.city, entry.state, entry.prefix].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Zona sin definir';
};

export const WhatsappInventoryPanel = ({
  numbers,
  tenants,
  loading,
  error,
  onRefresh,
  onReserve,
  onRelease,
  onAssign,
  onCreateNumber,
  onRegisterExternal,
  parte,
}: WhatsappInventoryPanelProps) => {
  const formId = useId();
  const unassignedValue = `${formId}-unassigned`;
  const [assignTargets, setAssignTargets] = useState<Record<string, string>>({});
  const [createForm, setCreateForm] = useState<WhatsappNumberCreatePayload>({
    phone_number: '',
    sender_id: '',
    status: 'available',
    tenant_slug: '',
  });
  const [verificationForm, setVerificationForm] = useState<WhatsappExternalNumberPayload>({
    number: '',
    sender_id: '',
    status: 'verified',
    tenant_slug: '',
  });

  const tenantOptions = useMemo(() => tenants.filter((tenant) => tenant.status === 'active' || tenant.is_active), [tenants]);

  const handleAssign = (id: string | number) => {
    const key = String(id);
    const target = assignTargets[key];
    if (target) {
      onAssign({ number_id: id, tenant_slug: target });
    }
  };

  return (
    <Card className="border-muted/60 shadow-sm">
      <CardHeader className={cn('flex flex-row items-center justify-between gap-3 space-y-0 p-4', parte === 'alta' && 'hidden')}>
        <div>
          <h2 className="font-semibold">Inventario de WhatsApp</h2>
          <CardDescription>Qué número tiene cada organización. La conexión con Meta se comprueba aparte.</CardDescription>
        </div>
        <Button variant="outline" size="sm" className="min-h-11" onClick={onRefresh} disabled={loading}>
          <RefreshCw aria-hidden="true" className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Recargar
        </Button>
      </CardHeader>
      <CardContent className={cn('grid gap-5 p-4', parte !== 'alta' && 'pt-0')}>
        {error ? (
          <div role="alert" className={cn('rounded-md border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive', parte === 'alta' && 'hidden')}>{error}</div>
        ) : (
          <div className={cn('overflow-auto rounded-lg border', parte === 'alta' && 'hidden', parte && 'max-h-[calc(100dvh-20rem)] min-h-40')}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Número</TableHead>
                  <TableHead>Zona</TableHead>
                  <TableHead>Estado registrado</TableHead>
                  <TableHead>Organización</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                      Cargando inventario...
                    </TableCell>
                  </TableRow>
                ) : numbers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                      No hay números cargados en el inventario.
                    </TableCell>
                  </TableRow>
                ) : (
                  numbers.map((number) => {
                    const status = Object.prototype.hasOwnProperty.call(STATUS_LABELS, number.status)
                      ? STATUS_LABELS[number.status]
                      : { label: 'Estado no informado', variant: 'outline' as const };
                    const assignKey = String(number.id);

                    return (
                      <TableRow key={assignKey}>
                        <TableCell className="font-mono">{number.phone_number}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{buildZoneLabel(number)}</TableCell>
                        <TableCell>
                          <Badge variant={status.variant}>{status.label}</Badge>
                        </TableCell>
                        <TableCell>
                          {number.tenant_nombre || number.tenant_slug || '—'}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            {number.status === 'available' && (
                              <Button size="sm" variant="outline" className="min-h-11" onClick={() => onReserve({ number_id: number.id, tenant_slug: number.tenant_slug })}>
                                Reservar
                              </Button>
                            )}
                            {(number.status === 'reserved' || number.status === 'available') && (
                              <div className="flex items-center gap-2">
                                <Select
                                  value={assignTargets[assignKey] || ''}
                                  onValueChange={(value) => setAssignTargets((prev) => ({ ...prev, [assignKey]: value }))}
                                >
                                  <SelectTrigger className="min-h-11 w-40" aria-label={`Organización para ${number.phone_number}`}>
                                    <SelectValue placeholder="Elegir organización" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {tenantOptions.map((tenant) => (
                                      <SelectItem key={tenant.slug} value={tenant.slug}>
                                        {tenant.nombre}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <Button size="sm" className="min-h-11" onClick={() => handleAssign(number.id)} disabled={!assignTargets[assignKey]}>
                                  Asignar
                                </Button>
                              </div>
                            )}
                            {(number.status === 'assigned' || number.status === 'reserved' || number.status === 'verified') && (
                              <Button size="sm" variant="ghost" className="min-h-11" onClick={() => onRelease({ number_id: number.id })}>
                                Quitar asignación del inventario
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        )}

        {parte ? null : <Separator />}

        <div className={cn('grid gap-6 md:grid-cols-2', parte === 'lista' && 'hidden')}>
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Registrar número en inventario</h2>
              <p className="text-xs text-muted-foreground">Guarda un número existente y su identificador de remitente en la plataforma.</p>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`${formId}-create-number`}>Número</Label>
                <Input
                  id={`${formId}-create-number`}
                  className="min-h-11"
                  value={createForm.phone_number}
                  onChange={(event) => setCreateForm((prev) => ({ ...prev, phone_number: event.target.value }))}
                  placeholder="Ej: +549261555111"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${formId}-create-sender`}>Identificador de remitente</Label>
                <Input
                  id={`${formId}-create-sender`}
                  className="min-h-11"
                  value={createForm.sender_id}
                  onChange={(event) => setCreateForm((prev) => ({ ...prev, sender_id: event.target.value }))}
                  placeholder="whatsapp:+549261555111"
                />
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`${formId}-create-tenant`}>Organización (opcional)</Label>
                <Select
                  value={createForm.tenant_slug || unassignedValue}
                  onValueChange={(value) => setCreateForm((prev) => ({ ...prev, tenant_slug: value === unassignedValue ? '' : value }))}
                >
                  <SelectTrigger id={`${formId}-create-tenant`} className="min-h-11">
                    <SelectValue placeholder="Elegir organización" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={unassignedValue}>Sin asignar</SelectItem>
                    {tenantOptions.map((tenant) => (
                      <SelectItem key={tenant.slug} value={tenant.slug}>
                        {tenant.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${formId}-create-status`}>Estado inicial registrado</Label>
                <Select
                  value={createForm.status || 'available'}
                  onValueChange={(value) => setCreateForm((prev) => ({ ...prev, status: value as WhatsappNumberStatus }))}
                >
                  <SelectTrigger id={`${formId}-create-status`} className="min-h-11">
                    <SelectValue placeholder="Seleccionar estado" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="available">Disponible</SelectItem>
                    <SelectItem value="reserved">Reservado</SelectItem>
                    <SelectItem value="assigned">Asignado</SelectItem>
                    <SelectItem value="verified">Verificación declarada</SelectItem>
                    <SelectItem value="disabled">Deshabilitado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button
              className="min-h-11"
              onClick={() =>
                onCreateNumber({
                  ...createForm,
                  tenant_slug: createForm.tenant_slug ? createForm.tenant_slug : null,
                })
              }
              disabled={!createForm.phone_number || !createForm.sender_id}
            >
              Guardar en inventario
            </Button>
          </div>

          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Registrar número externo</h2>
              <p className="text-xs text-muted-foreground">Guarda el remitente y su asignación. Este registro no verifica el número con Meta ni prueba la entrega de mensajes.</p>
            </div>
            <div className="grid gap-3">
              <div className="space-y-2">
                <Label htmlFor={`${formId}-external-number`}>Número externo</Label>
                <Input
                  id={`${formId}-external-number`}
                  className="min-h-11"
                  value={verificationForm.number}
                  onChange={(event) => setVerificationForm((prev) => ({ ...prev, number: event.target.value }))}
                  placeholder="Ej: +549261555111"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${formId}-external-sender`}>Identificador de remitente externo</Label>
                <Input
                  id={`${formId}-external-sender`}
                  className="min-h-11"
                  value={verificationForm.sender_id}
                  onChange={(event) => setVerificationForm((prev) => ({ ...prev, sender_id: event.target.value }))}
                  placeholder="Sender ID"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${formId}-external-tenant`}>Organización del número externo</Label>
                <Select
                  value={verificationForm.tenant_slug || ''}
                  onValueChange={(value) => setVerificationForm((prev) => ({ ...prev, tenant_slug: value }))}
                >
                  <SelectTrigger id={`${formId}-external-tenant`} className="min-h-11">
                    <SelectValue placeholder="Elegir organización" />
                  </SelectTrigger>
                  <SelectContent>
                    {tenantOptions.map((tenant) => (
                      <SelectItem key={tenant.slug} value={tenant.slug}>
                        {tenant.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() =>
                  onRegisterExternal({
                    ...verificationForm,
                    tenant_slug: verificationForm.tenant_slug ? verificationForm.tenant_slug : null,
                  })
                }
                disabled={!verificationForm.number || !verificationForm.sender_id || !verificationForm.tenant_slug}
              >
                Guardar registro externo
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
