"use client";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export type ActionResult = { error?: string; token?: string; done?: number };

export function Popup({ label, title, outline, children }: { label: string; title: string; outline?: boolean; children: ReactNode }) {
  return <Dialog><DialogTrigger asChild><Button className="api-button" variant={outline ? "outline" : "default"}>{label}</Button></DialogTrigger>
    <DialogContent className="api-popup"><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription className="sr-only">{label}</DialogDescription></DialogHeader>{children}</DialogContent></Dialog>;
}
/** A form that says what went wrong in place, and shows a new token once. `confirm` asks before sending. */
export function ActionForm({ action, submit, outline, confirm, inline, oneTime, disabled, children }: { action: (state: ActionResult, form: FormData) => Promise<ActionResult>; submit: string; outline?: boolean; confirm?: string; inline?: boolean; oneTime?: boolean; disabled?: boolean; children: ReactNode }) {
  const [state, send, pending] = useActionState(action, {}), [asking, setAsking] = useState(false);
  useEffect(() => { if (state.done && !state.token) toast.success("Saved"); }, [state]);
  return <form action={(data) => { setAsking(false); if (oneTime) data.set("form", crypto.randomUUID()); send(data); }} className={inline ? "api-form api-inline" : "api-form"}>
    {children}
    {asking ? <div className="api-ask" role="alert"><p>{confirm}</p><Button type="button" className="api-button" variant="outline" onClick={() => setAsking(false)}>Keep</Button><Button className="api-button" disabled={pending}>{submit}</Button></div>
      : <Button className="api-button" variant={outline ? "outline" : "default"} disabled={pending || disabled} {...(confirm ? { type: "button" as const, onClick: () => setAsking(true) } : {})}>{submit}</Button>}
    {state.error && <p role="alert" className="api-warn">{state.error}</p>}
    {state.token && <div role="status" className="api-new"><p>Copy this token now. It will not be shown again.</p><code>{state.token}</code><Button type="button" className="api-button" variant="outline" onClick={() => navigator.clipboard.writeText(state.token!).then(() => toast.success("Copied"), () => toast.error("Select the token and copy it."))}>Copy</Button></div>}
  </form>;
}