import React, { useEffect, useRef, useState } from "react";
import { XCircle } from "lucide-react";
import { cancelClaim } from "@/api/trackingExperience";

export interface ClaimCancellationState {
  available: boolean;
  cancelled: boolean;
  endpoint: string;
}

/** Read the backend contract strictly; anything unexpected hides the control. */
export function parseClaimCancellation(value: unknown): ClaimCancellationState | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.available !== "boolean" || typeof record.cancelled !== "boolean"
    || typeof record.endpoint !== "string" || !/^\/api\/public\/tracking\/claims\/\d{1,10}\/cancel$/.test(record.endpoint)) return null;
  return { available: record.available, cancelled: record.cancelled, endpoint: record.endpoint };
}

/**
 * «Cancelar este reclamo»: asked for in the screen-reader review (TDF, 2/12). Two steps on
 * the page itself (no browser dialog), and the result is announced and takes focus.
 */
export function ClaimCancel({ state, pin, onCancelled }: { state: ClaimCancellationState; pin: string; onCancelled?: () => void }) {
  const [cancelled, setCancelled] = useState(state.cancelled);
  const [asking, setAsking] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const done = useRef<HTMLParagraphElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { setCancelled(state.cancelled); }, [state.cancelled, state.endpoint]);
  useEffect(() => { if (asking) confirm.current?.focus(); }, [asking]);

  if (!state.available && !cancelled) return null;
  const send = async () => {
    if (sending || !pin) return;
    setSending(true); setError("");
    try {
      await cancelClaim({ endpoint: state.endpoint, pin });
      if (!mounted.current) return;
      setCancelled(true); setAsking(false);
      window.setTimeout(() => done.current?.focus(), 0);
      onCancelled?.();
    } catch {
      if (mounted.current) setError("No pudimos cancelar el reclamo. Probá de nuevo en unos minutos.");
    } finally {
      if (mounted.current) setSending(false);
    }
  };
  const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-base font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60";

  return (
    <section data-testid="claim-cancel" aria-labelledby="claim-cancel-title"
      className="mt-4 rounded-xl border border-border bg-background/60 p-4">
      <h3 id="claim-cancel-title" className="text-base font-semibold">
        {cancelled ? "Reclamo cancelado" : "¿Lo enviaste por error?"}
      </h3>
      {cancelled ? (
        <p ref={done} tabIndex={-1} className="mt-1 text-sm text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          Cancelaste este reclamo. No hace falta que hagas nada más. Si lo necesitás, podés crear uno nuevo.
        </p>
      ) : asking ? (
        <div role="group" aria-labelledby="claim-cancel-question">
          <p id="claim-cancel-question" className="mt-1 text-sm">¿Seguro que querés cancelar este reclamo? El equipo ya no lo va a atender.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button ref={confirm} type="button" disabled={sending} onClick={() => void send()}
              className={`${button} border-destructive bg-destructive text-destructive-foreground`}>
              <XCircle size={18} aria-hidden="true" />{sending ? "Cancelando…" : "Sí, cancelar el reclamo"}
            </button>
            <button type="button" disabled={sending} onClick={() => setAsking(false)} className={`${button} border-border`}>
              No, dejarlo como está
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">Mientras no esté resuelto, podés cancelarlo vos.</p>
          <button type="button" onClick={() => setAsking(true)} className={`${button} mt-3 border-border`}>
            <XCircle size={18} aria-hidden="true" />Cancelar este reclamo
          </button>
        </>
      )}
      <p role="status" aria-live="polite" className="sr-only">{cancelled ? "Reclamo cancelado." : ""}</p>
      <p role="alert" className="mt-2 text-sm text-destructive empty:hidden">{error}</p>
    </section>
  );
}
