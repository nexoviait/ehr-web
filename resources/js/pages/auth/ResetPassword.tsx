import { useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { AuthLayout, Field, FormAlert } from "@/components/auth-layout";
import { PrimaryButton } from "@/components/app-ui";
import { api, ensureCsrf } from "@/lib/api";
import { check, compact, focusFirstError, parseFormError, type FieldErrors } from "@/lib/form-errors";
import { cn } from "@/lib/utils";

const MIN_PASSWORD = 8;

const validate = (password: string, confirmation: string) =>
  compact({ password: check.newPassword(password, MIN_PASSWORD), password_confirmation: check.confirmation(confirmation, password) });

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") ?? "";
  const email = params.get("email") ?? "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  function update(nextPassword: string, nextConfirmation: string) {
    setPassword(nextPassword);
    setConfirmation(nextConfirmation);
    setAlert(null);
    if (submitted || Object.keys(errors).length) {
      const found = validate(nextPassword, nextConfirmation);
      // Only keep errors for fields that already showed one, or everything after a submit.
      setErrors(submitted ? found : compact({ password: errors.password && found.password, password_confirmation: errors.password_confirmation && found.password_confirmation }));
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setAlert(null);
    const found = validate(password, confirmation);
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirstError(form.current, found);
      return;
    }

    setBusy(true);
    try {
      await ensureCsrf();
      await api.post("/auth/reset-password", { token, email, password, password_confirmation: confirmation });
      toast.success("Password updated. Please sign in.");
      navigate("/login", { replace: true });
    } catch (err) {
      const failure = parseFormError(err);
      // Token and email problems mean the link itself is bad: say so above the form.
      const linkProblem = failure.fields.email ?? failure.fields.token;
      setErrors(compact({ password: failure.fields.password, password_confirmation: failure.fields.password_confirmation }));
      setAlert(linkProblem ? `${linkProblem} Request a new reset link if this one has expired.` : failure.message);
    } finally {
      setBusy(false);
    }
  }

  const toggle = (
    <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide passwords" : "Show passwords"} aria-pressed={show} className="rounded p-1 text-muted-foreground hover:text-foreground">
      {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
    </button>
  );
  const longEnough = password.length >= MIN_PASSWORD;

  return (
    <AuthLayout>
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Set a new password</h1>
        <p className="mt-2 text-muted-foreground">{email ? `For ${email}` : "Open this page from the link in your email."}</p>
      </div>
      {token && email ? (
        <form ref={form} className="mt-8 space-y-6" onSubmit={submit} noValidate>
          <FormAlert message={alert} />
          <Field
            label="New password"
            icon={Lock}
            name="password"
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => update(e.target.value, confirmation)}
            error={errors.password}
            placeholder="Create a new password"
            autoComplete="new-password"
            right={toggle}
            hint={<span className={cn("inline-flex items-center gap-1", longEnough && "text-success")}><Check className={cn("h-3.5 w-3.5", !longEnough && "opacity-40")} aria-hidden /> At least {MIN_PASSWORD} characters</span>}
          />
          <Field label="Confirm password" icon={Lock} name="password_confirmation" type={show ? "text" : "password"} value={confirmation} onChange={(e) => update(password, e.target.value)} error={errors.password_confirmation} placeholder="Re-enter the new password" autoComplete="new-password" />
          <PrimaryButton type="submit" className="w-full" disabled={busy} aria-busy={busy}>
            {busy ? <><Loader2 className="h-5 w-5 animate-spin" /> Saving…</> : <>Update password <ArrowRight className="h-5 w-5" /></>}
          </PrimaryButton>
        </form>
      ) : (
        <div className="mt-8 space-y-4">
          <FormAlert message="This reset link is incomplete or invalid." />
          <p className="text-center text-sm"><Link to="/forgot-password" className="font-medium text-primary underline underline-offset-4">Request a new reset link</Link></p>
        </div>
      )}
      <div className="mt-6 text-center">
        <Link to="/login" className="inline-flex items-center gap-1.5 font-medium text-primary"><ArrowLeft className="h-4 w-4" /> Back to Login</Link>
      </div>
    </AuthLayout>
  );
}
