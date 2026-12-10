import { useRef, useState, type ChangeEvent, type FocusEvent, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Check, Eye, EyeOff, Loader2, Lock, Mail, User as UserIcon } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { AuthLayout, Field, FormAlert } from "@/components/auth-layout";
import { PrimaryButton } from "@/components/app-ui";
import { check, compact, focusFirstError, parseFormError, type FieldErrors } from "@/lib/form-errors";
import { cn } from "@/lib/utils";

type Mode = "signin" | "signup";
type Values = { name: string; email: string; password: string; password_confirmation: string; remember: boolean };
type TextField = Exclude<keyof Values, "remember">;

const EMPTY: Values = { name: "", email: "", password: "", password_confirmation: "", remember: false };
const MIN_PASSWORD = 8;

/** The same rules the server applies, so most mistakes are caught before a round trip. */
function validate(v: Values, mode: Mode): FieldErrors {
  return compact(mode === "signin"
    ? { email: check.email(v.email), password: check.required(v.password, "Enter your password.") }
    : {
        name: check.required(v.name, "Enter your full name."),
        email: check.email(v.email),
        password: check.newPassword(v.password, MIN_PASSWORD),
        password_confirmation: check.confirmation(v.password_confirmation, v.password),
      });
}

export default function AuthPage({ initialMode }: { initialMode: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;

  if (user) return <Navigate to={user.home} replace />;

  function switchMode(next: Mode) {
    setMode(next);
    setErrors({});
    setAlert(null);
    setSubmitted(false);
    setValues((v) => ({ ...EMPTY, email: v.email }));
    navigate(next === "signin" ? "/login" : "/register", { replace: true });
  }

  /** Re-checks a field as it's corrected, so an error disappears the moment it's fixed. */
  function recheck(next: Values, fields: TextField[]) {
    const all = validate(next, mode);
    setErrors((prev) => {
      const out = { ...prev };
      for (const f of fields) {
        if (all[f] && (submitted || prev[f])) out[f] = all[f];
        else delete out[f];
      }
      return out;
    });
  }

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    const field = e.target.name as keyof Values;
    const next = { ...values, [field]: field === "remember" ? e.target.checked : e.target.value };
    setValues(next);
    setAlert(null);
    if (field !== "remember") recheck(next, field === "password" && next.password_confirmation ? ["password", "password_confirmation"] : [field]);
  }

  /** Leaving a field you typed in checks it; leaving an empty one doesn't nag until you submit. */
  function onBlur(e: FocusEvent<HTMLInputElement>) {
    const field = e.target.name as TextField;
    if (!values[field] && !submitted) return;
    const err = validate(values, mode)[field];
    setErrors((prev) => {
      const out = { ...prev };
      if (err) out[field] = err;
      else delete out[field];
      return out;
    });
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setAlert(null);

    const found = validate(values, mode);
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirstError(form.current, found);
      return;
    }

    setBusy(true);
    try {
      const email = values.email.trim();
      const next = mode === "signup"
        ? await register({ name: values.name.trim(), email, password: values.password, password_confirmation: values.password_confirmation })
        : await login(email, values.password, values.remember);
      toast.success(mode === "signup" ? "Welcome to EHR-BD" : `Welcome back, ${next.name}`);
      navigate(from && from.startsWith(next.home) ? from : next.home, { replace: true });
    } catch (err) {
      const failure = parseFormError(err);
      if (mode === "signin") {
        // The form already checked the format, so a 422 here means the credentials were wrong.
        // Say so once, above the form, and let the person retype the password.
        const message = failure.message ?? failure.fields.email ?? failure.fields.password ?? null;
        setAlert(message);
        if (Object.keys(failure.fields).length) {
          setValues((v) => ({ ...v, password: "" }));
          setErrors({});
          form.current?.querySelector<HTMLInputElement>('input[name="password"]')?.focus();
        }
      } else {
        setErrors(failure.fields);
        setAlert(failure.message);
        focusFirstError(form.current, failure.fields);
      }
    } finally {
      setBusy(false);
    }
  }

  const passwordToggle = (
    <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} className="rounded p-1 text-muted-foreground hover:text-foreground">
      {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
    </button>
  );
  const longEnough = values.password.length >= MIN_PASSWORD;

  return (
    <AuthLayout>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{mode === "signin" ? "Welcome back" : "Create your account"}</h1>
      <p className="mt-1.5 text-sm text-muted-foreground sm:text-base">
        {mode === "signin" ? "Sign in to your patient, doctor, pharmacy, lab or admin portal." : "Register as a patient. Staff accounts are approved by administration."}
      </p>
      <div className="mt-6 grid grid-cols-2 rounded-xl bg-muted p-1 text-sm font-semibold" role="tablist" aria-label="Sign in or sign up">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => mode !== m && switchMode(m)}
            className={cn("h-10 rounded-lg transition", mode === m ? "bg-card text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground")}
          >
            {m === "signin" ? "Sign in" : "Sign up"}
          </button>
        ))}
      </div>

      <form ref={form} className="mt-6 space-y-5" onSubmit={submit} noValidate>
        <FormAlert message={alert} />

        {mode === "signup" && (
          <Field label="Full name" icon={UserIcon} name="name" value={values.name} onChange={onChange} onBlur={onBlur} error={errors.name} maxLength={200} placeholder="Your full name" autoComplete="name" />
        )}
        <Field label="Email address" icon={Mail} name="email" type="email" inputMode="email" value={values.email} onChange={onChange} onBlur={onBlur} error={errors.email} maxLength={255} placeholder="you@example.com" autoComplete="email" autoCapitalize="none" spellCheck={false} />
        <Field
          label="Password"
          icon={Lock}
          name="password"
          type={show ? "text" : "password"}
          value={values.password}
          onChange={onChange}
          onBlur={onBlur}
          error={errors.password}
          placeholder={mode === "signup" ? "Create a password" : "Your password"}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          right={passwordToggle}
          hint={mode === "signup" ? (
            <span className={cn("inline-flex items-center gap-1", longEnough && "text-success")}>
              <Check className={cn("h-3.5 w-3.5", !longEnough && "opacity-40")} aria-hidden /> At least {MIN_PASSWORD} characters
            </span>
          ) : undefined}
        />
        {mode === "signup" && (
          <Field label="Confirm password" icon={Lock} name="password_confirmation" type={show ? "text" : "password"} value={values.password_confirmation} onChange={onChange} onBlur={onBlur} error={errors.password_confirmation} placeholder="Re-enter your password" autoComplete="new-password" />
        )}

        {mode === "signin" && (
          <div className="flex items-center justify-between text-sm">
            <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
              <input type="checkbox" name="remember" checked={values.remember} onChange={onChange} className="h-4 w-4 rounded accent-[var(--primary)]" /> Keep me signed in
            </label>
            <Link to="/forgot-password" className="font-medium text-primary hover:underline">Forgot password?</Link>
          </div>
        )}

        <PrimaryButton type="submit" className="w-full" disabled={busy} aria-busy={busy}>
          {busy ? <><Loader2 className="h-5 w-5 animate-spin" /> {mode === "signin" ? "Signing in…" : "Creating account…"}</> : <>{mode === "signin" ? "Sign in" : "Create account"} <ArrowRight className="h-5 w-5" /></>}
        </PrimaryButton>
      </form>
    </AuthLayout>
  );
}
