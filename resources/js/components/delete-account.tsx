import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { keys } from "@/hooks/queries";
import { forgetActingPatient } from "@/lib/acting-patient-store";
import { parseFormError, type FieldErrors } from "@/lib/form-errors";

const fieldCls = "h-11 w-full rounded-xl border border-border bg-card px-3.5 text-base outline-none focus:border-destructive focus:ring-2 focus:ring-destructive/20 aria-[invalid=true]:border-destructive sm:text-sm";

/** Profile → Security: a patient permanently deletes their own account (confirmed with the password). */
export function DeleteAccountForm() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  const remove = useMutation({
    mutationFn: () => api.delete<{ message: string }>("/account", { data: { password } }).then((r) => r.data),
    onSuccess: async (r) => {
      await qc.cancelQueries();
      qc.clear();
      forgetActingPatient();
      qc.setQueryData(keys.me, null);
      toast.success(r.message);
      navigate("/login", { replace: true });
    },
    onError: (e) => { const f = parseFormError(e); setErrors(Object.keys(f.fields).length ? f.fields : { form: f.message ?? "Could not delete the account." }); },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const local: FieldErrors = {};
    if (!password) local.password = "Enter your password.";
    if (!confirmed) local.confirm = "Tick the box to confirm.";
    if (Object.keys(local).length) { setErrors(local); return; }
    remove.mutate();
  }

  return (
    <form onSubmit={submit} noValidate className="mx-4 mb-6 max-w-md space-y-4 rounded-2xl border border-destructive/25 bg-destructive/5 p-4 sm:mx-6 sm:p-5">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden />
        <div className="text-sm">
          <h3 className="font-bold text-destructive">Delete account</h3>
          <p className="mt-1 text-muted-foreground">
            Your name, email, password, profile, photo and notifications are erased, you are signed out everywhere and
            upcoming appointments are cancelled. Medical records the clinic must keep by law stay, no longer linked to
            your name. <Link to="/delete-account" className="font-medium text-primary">Details</Link>
          </p>
        </div>
      </div>
      {errors.form && <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">{errors.form}</p>}
      <div>
        <label htmlFor="delete-password" className="mb-1.5 block text-sm font-medium">Password</label>
        <input
          id="delete-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => { setPassword(e.target.value); setErrors(({ password: _, form: __, ...rest }) => rest); }}
          aria-invalid={!!errors.password || undefined}
          className={fieldCls}
        />
        {errors.password && <p className="mt-1 text-xs text-destructive" role="alert">{errors.password}</p>}
      </div>
      <div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-destructive" checked={confirmed} onChange={(e) => { setConfirmed(e.target.checked); setErrors(({ confirm: _, ...rest }) => rest); }} />
          <span>I understand my account will be permanently deleted and this cannot be undone.</span>
        </label>
        {errors.confirm && <p className="mt-1 text-xs text-destructive" role="alert">{errors.confirm}</p>}
      </div>
      <button
        type="submit"
        disabled={remove.isPending}
        aria-busy={remove.isPending}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-destructive px-5 text-sm font-semibold text-white transition hover:bg-destructive/90 disabled:opacity-60"
      >
        {remove.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Deleting…</> : <><Trash2 className="h-4 w-4" /> Delete my account</>}
      </button>
    </form>
  );
}
