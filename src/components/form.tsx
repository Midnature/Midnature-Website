"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { welcomed } from "@/lib/welcomed";
import type { FormState } from "@/lib/server-utils";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

export function Notice({ state }: { state: FormState }) {
  if (!state?.error && !state?.ok) return null;
  return (
    <p role={state.error ? "alert" : "status"} className={`rounded-md px-3 py-2 text-sm ${state.error ? "bg-bad-wash text-bad" : "bg-good-wash text-good"}`}>
      {state.error ?? state.ok}
    </p>
  );
}

/** A form wired to a server action, with its result shown underneath. */
export function ActionForm({ action, children, className, resetOnOk, confirm, joins }: { action: Action; children: ReactNode; className?: string; resetOnOk?: boolean; confirm?: string; joins?: boolean }) {
  const [state, run] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnOk) ref.current?.reset();
    if (state?.ok && joins) welcomed();
  }, [state, resetOnOk, joins]);
  return (
    <form
      ref={ref}
      className={className ?? "space-y-4"}
      onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}
      action={run}
    >
      {children}
      <Notice state={state} />
    </form>
  );
}

export function Submit({ children, className = "btn-main", name, value }: { children: ReactNode; className?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" name={name} value={value} disabled={pending} aria-busy={pending} className={className}>{pending ? "Working…" : children}</button>;
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
