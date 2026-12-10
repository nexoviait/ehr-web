import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Loader2, Mail } from "lucide-react";
import { AuthLayout, Field, FormAlert } from "@/components/auth-layout";
import { PrimaryButton } from "@/components/app-ui";
import { api, ensureCsrf } from "@/lib/api";
import { check, parseFormError } from "@/lib/form-errors";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [alert, setAlert] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setAlert(null);
    const problem = check.email(email);
    setError(problem);
    if (problem) {
      input.current?.focus();
      return;
    }

    setBusy(true);
    try {
      await ensureCsrf();
      const { data } = await api.post<{ message: string }>("/auth/forgot-password", { email: email.trim() });
      setSent(data.message);
    } catch (err) {
      const failure = parseFormError(err);
      setError(failure.fields.email);
      setAlert(failure.message);
      if (failure.fields.email) input.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Forgot your password?</h1>
        <p className="mt-2 text-muted-foreground">Enter your account email and we'll send a reset link.</p>
      </div>
      {sent ? (
        <div className="mt-8 space-y-4">
          <FormAlert tone="success" message={sent} />
          <p className="text-center text-sm text-muted-foreground">
            Didn't get it? Check your spam folder, or{" "}
            <button type="button" onClick={() => setSent(null)} className="font-medium text-primary underline underline-offset-4">try again</button>.
          </p>
        </div>
      ) : (
        <form className="mt-8 space-y-6" onSubmit={submit} noValidate>
          <FormAlert message={alert} />
          <Field
            ref={input}
            label="Email"
            icon={Mail}
            name="email"
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setAlert(null); if (error) setError(check.email(e.target.value)); }}
            onBlur={() => email && setError(check.email(email))}
            error={error}
            maxLength={255}
            placeholder="you@example.com"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
          />
          <PrimaryButton type="submit" className="w-full" disabled={busy} aria-busy={busy}>
            {busy ? <><Loader2 className="h-5 w-5 animate-spin" /> Sending…</> : <>Send reset link <ArrowRight className="h-5 w-5" /></>}
          </PrimaryButton>
        </form>
      )}
      <div className="mt-6 text-center">
        <Link to="/login" className="inline-flex items-center gap-1.5 font-medium text-primary"><ArrowLeft className="h-4 w-4" /> Back to Login</Link>
      </div>
    </AuthLayout>
  );
}
