import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { parseFormError, type FieldErrors } from "@/lib/form-errors";
import { cn } from "@/lib/utils";

const fieldCls = "h-11 w-full rounded-xl border border-border bg-card px-3.5 pr-10 text-base outline-none focus:border-primary focus:ring-2 focus:ring-ring/30 aria-[invalid=true]:border-destructive sm:text-sm";

/** Change the password while signed in. Other browsers and devices are signed out by the server. */
export function ChangePasswordForm() {
  const [v, setV] = useState({ current_password: "", password: "", password_confirmation: "" });
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const save = useMutation({
    mutationFn: () => api.put<{ message: string }>("/auth/password", v).then((r) => r.data),
    onSuccess: (r) => { toast.success(r.message); setV({ current_password: "", password: "", password_confirmation: "" }); setErrors({}); },
    onError: (e) => { const f = parseFormError(e); setErrors(Object.keys(f.fields).length ? f.fields : { form: f.message ?? "Could not change the password." }); },
  });
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => { setV((x) => ({ ...x, [k]: e.target.value })); setErrors(({ [k]: _, form: __, ...rest }) => rest); };

  const rules = [
    { ok: v.password.length >= 8, text: "At least 8 characters" },
    { ok: /[a-z]/i.test(v.password), text: "A letter" },
    { ok: /\d/.test(v.password), text: "A number" },
  ];

  function submit(e: FormEvent) {
    e.preventDefault();
    const local: FieldErrors = {};
    if (!v.current_password) local.current_password = "Enter your current password.";
    if (!rules.every((r) => r.ok)) local.password = "The new password needs at least 8 characters with a letter and a number.";
    else if (v.password !== v.password_confirmation) local.password_confirmation = "The passwords don't match.";
    if (Object.keys(local).length) { setErrors(local); return; }
    save.mutate();
  }

  const field = (k: keyof typeof v, label: string, autoComplete: string) => (
    <div>
      <label htmlFor={`pw-${k}`} className="mb-1.5 block text-sm font-medium">{label}</label>
      <div className="relative">
        <input id={`pw-${k}`} type={show ? "text" : "password"} value={v[k]} onChange={set(k)} autoComplete={autoComplete} aria-invalid={!!errors[k] || undefined} className={fieldCls} />
        {k === "current_password" && (
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide passwords" : "Show passwords"} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
      {errors[k] && <p className="mt-1 text-xs text-destructive" role="alert">{errors[k]}</p>}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="max-w-md space-y-4 p-4 sm:p-6">
      <div className="flex items-start gap-3 rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
        <KeyRound className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        After changing it you stay signed in here, and every other browser and device is signed out.
      </div>
      {errors.form && <p className="rounded-xl bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">{errors.form}</p>}
      {field("current_password", "Current password", "current-password")}
      {field("password", "New password", "new-password")}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {rules.map((r) => (
          <li key={r.text} className={cn("inline-flex items-center gap-1", r.ok ? "text-emerald-700" : "text-muted-foreground")}><Check className={cn("h-3.5 w-3.5", !r.ok && "opacity-40")} aria-hidden />{r.text}</li>
        ))}
      </ul>
      {field("password_confirmation", "Confirm new password", "new-password")}
      <button type="submit" disabled={save.isPending} className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-60">
        {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Change password
      </button>
    </form>
  );
}
