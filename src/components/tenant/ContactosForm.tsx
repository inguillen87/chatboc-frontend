import React, { useEffect, useId, useState } from "react";
import type { ContactsConfig } from "@/types/TenantConfig";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ContactosFormProps {
  value: ContactsConfig;
  saving: boolean;
  onSave: (value: ContactsConfig) => void;
}

const CAMPOS = [
  { clave: "telefono", etiqueta: "Teléfono", tipo: "tel", autoComplete: "tel" },
  { clave: "whatsapp_humano", etiqueta: "WhatsApp (atención humana)", tipo: "tel", autoComplete: "off" },
  { clave: "email", etiqueta: "Email", tipo: "email", autoComplete: "email" },
] as const;

type Borrador = Record<(typeof CAMPOS)[number]["clave"], string>;

const desde = (value: ContactsConfig): Borrador => ({
  telefono: value.telefono || "",
  whatsapp_humano: value.whatsapp_humano || "",
  email: value.email || "",
});

/**
 * The organization's contact details. What is typed stays on the screen until «Guardar contacto»:
 * saving on every key press dropped the letters typed while the previous save was still on its way.
 */
export function ContactosForm({ value, saving, onSave }: ContactosFormProps) {
  const id = useId();
  const guardado = JSON.stringify(desde(value));
  const [borrador, setBorrador] = useState<Borrador>(() => desde(value));

  // What the server confirms (after saving, or after «Recargar») replaces the draft.
  useEffect(() => {
    setBorrador(JSON.parse(guardado) as Borrador);
  }, [guardado]);

  const limpio: Borrador = {
    telefono: borrador.telefono.trim(),
    whatsapp_humano: borrador.whatsapp_humano.trim(),
    email: borrador.email.trim(),
  };
  const hayCambios = JSON.stringify(limpio) !== guardado;

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (hayCambios && !saving) onSave({ ...value, ...limpio });
      }}
    >
      {CAMPOS.map((campo) => (
        <div key={campo.clave} className="space-y-2">
          <Label htmlFor={`${id}-${campo.clave}`}>{campo.etiqueta}</Label>
          <Input
            id={`${id}-${campo.clave}`}
            type={campo.tipo}
            autoComplete={campo.autoComplete}
            value={borrador[campo.clave]}
            onChange={(event) => setBorrador((actual) => ({ ...actual, [campo.clave]: event.target.value }))}
          />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="min-h-11" disabled={!hayCambios || saving}>
          {saving ? "Guardando…" : "Guardar contacto"}
        </Button>
        {hayCambios && !saving ? (
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => setBorrador(JSON.parse(guardado) as Borrador)}>
            Descartar cambios
          </Button>
        ) : null}
        <p role="status" className="text-sm text-muted-foreground">
          {hayCambios ? "Tenés cambios sin guardar." : ""}
        </p>
      </div>
    </form>
  );
}

export default ContactosForm;
