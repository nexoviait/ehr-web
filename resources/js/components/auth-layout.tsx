import { useId, useState, type InputHTMLAttributes, type ReactNode, type Ref } from "react";
import { Activity, AlertCircle, CalendarCheck, CheckCircle2, FileHeart, Headphones, Lock, ShieldCheck, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { BrandLogo } from "@/components/site";
import { publicLinks } from "@/components/public-page";
import { useSite } from "@/hooks/site";
import { cn } from "@/lib/utils";

const highlights: [LucideIcon, string, string][] = [
  [ShieldCheck, "Private by design", "Role-based access, and every view of a record is logged."],
  [FileHeart, "One record, everywhere", "Notes, lab results, prescriptions and vaccinations together."],
  [CalendarCheck, "Care that stays in sync", "Appointments, prescriptions and the pharmacy share one source."],
];

const roles = ["Patients", "Doctors", "Pharmacy", "Lab"];

/**
 * Sign-in, sign-up and password pages. Phones: a brand header with the form on a sheet that
 * overlaps it. Large screens: a brand panel on the left, the form centred on the right.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  // Headline, subtitle, name, logo and help desk come from Settings (with sensible defaults).
  const site = useSite().data;
  const name = site?.site_name ?? "EHR-BD";
  const headline = site?.login_headline ?? "Your health records, prescriptions and reports in one secure place.";
  const tagline = site?.site_tagline ?? "Your health records, in one secure place.";
  const subtitle = site?.login_subtitle;

  return (
    <div className="flex min-h-dvh flex-col bg-background lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Large screens: brand panel */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-primary p-12 text-primary-foreground lg:flex xl:p-16">
        <Decor />
        <BrandLogo onBrand size="lg" className="relative" />
        <div className="relative max-w-lg">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider ring-1 ring-inset ring-white/20">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" aria-hidden /> Electronic Health Records · Bangladesh
          </p>
          <h2 className="mt-6 text-4xl font-extrabold leading-[1.1] tracking-tight xl:text-5xl">{headline}</h2>
          {subtitle && <p className="mt-4 text-lg opacity-85">{subtitle}</p>}
          <ul className="mt-10 space-y-5">
            {highlights.map(([Icon, title, text]) => (
              <li key={title} className="flex gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/15 ring-1 ring-inset ring-white/20"><Icon className="h-5 w-5" aria-hidden /></span>
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-sm opacity-80">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative flex flex-wrap items-center justify-between gap-4 text-sm">
          <p className="flex flex-wrap gap-2">
            {roles.map((r) => <span key={r} className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium ring-1 ring-inset ring-white/15">{r}</span>)}
          </p>
          <p className="opacity-70">© {new Date().getFullYear()} {name}</p>
        </div>
      </section>

      {/* Phones and tablets: brand header */}
      <header className="relative overflow-hidden bg-gradient-primary px-6 pb-20 pt-[calc(2.25rem+env(safe-area-inset-top))] text-primary-foreground lg:hidden">
        <Decor />
        <div className="relative mx-auto max-w-md">
          <BrandLogo onBrand size="lg" />
          <p className="mt-6 text-2xl font-bold leading-snug tracking-tight">{tagline}</p>
          {subtitle && <p className="mt-1.5 text-sm opacity-85">{subtitle}</p>}
        </div>
      </header>

      <main className="relative -mt-12 flex-1 rounded-t-[2rem] bg-card px-6 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-8 shadow-[0_-12px_40px_-20px_rgb(0_0_0/0.25)] lg:mt-0 lg:flex lg:items-center lg:justify-center lg:rounded-none lg:bg-background lg:px-10 lg:py-16 lg:shadow-none">
        <div className="mx-auto w-full max-w-md lg:rounded-3xl lg:border lg:border-border lg:bg-card lg:p-10 lg:shadow-soft">
          {children}
          <p className="mt-8 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5" aria-hidden /> Encrypted connection · Every access is logged
          </p>
          <nav className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {publicLinks.map((l) => <Link key={l.to} to={l.to} className="hover:text-foreground">{l.label}</Link>)}
          </nav>
        </div>
      </main>

      {(site?.help_desk_title || site?.help_desk_phone) && (
        <a
          href={site.help_desk_phone ? `tel:${site.help_desk_phone.replace(/[^\d+]/g, "")}` : undefined}
          className="fixed bottom-6 right-6 hidden items-center gap-3 rounded-2xl bg-card px-4 py-3 shadow-soft ring-1 ring-border lg:flex"
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-primary-soft text-primary"><Headphones className="h-5 w-5" aria-hidden /></span>
          <span className="leading-tight">
            <span className="block text-xs font-bold uppercase tracking-wide text-muted-foreground">Help desk</span>
            <span className="text-sm font-semibold">{site.help_desk_title ?? site.help_desk_phone}</span>
            {site.help_desk_title && site.help_desk_phone && <span className="block text-xs text-muted-foreground">{site.help_desk_phone}</span>}
          </span>
        </a>
      )}
    </div>
  );
}

function Decor() {
  return (
    <>
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-black/10 blur-3xl" aria-hidden />
      <Activity className="pointer-events-none absolute -right-6 top-1/3 h-56 w-56 opacity-[0.07]" aria-hidden />
    </>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  ref?: Ref<HTMLInputElement>;
  label: string;
  icon: LucideIcon;
  right?: ReactNode;
  /** Shown under the field in red; also marks the input invalid for screen readers. */
  error?: string;
  /** Neutral help text under the field, hidden while an error is shown. */
  hint?: ReactNode;
};

/** Labelled input for the sign-in pages, with an inline error and a Caps Lock warning on password fields. */
export function Field({ label, icon: Icon, right, error, hint, id, onKeyUp, onBlur, ...p }: FieldProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const messageId = `${inputId}-message`;
  const [capsLock, setCapsLock] = useState(false);
  const isPassword = p.type === "password";

  return (
    <div>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium">{label}</label>
      <span
        className={cn(
          "flex h-12 items-center gap-3 rounded-xl border bg-card px-3.5 transition-[border-color,box-shadow] focus-within:ring-4",
          error ? "border-destructive focus-within:ring-destructive/10" : "border-border hover:border-foreground/25 focus-within:border-primary focus-within:ring-primary/10",
        )}
      >
        <Icon className={cn("h-[18px] w-[18px] shrink-0", error ? "text-destructive" : "text-muted-foreground")} aria-hidden />
        <input
          {...p}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? messageId : undefined}
          onKeyUp={(e) => { if (isPassword) setCapsLock(e.getModifierState("CapsLock")); onKeyUp?.(e); }}
          onBlur={(e) => { setCapsLock(false); onBlur?.(e); }}
          className="auth-input h-full min-w-0 flex-1 appearance-none border-0 bg-transparent p-0 text-base outline-none placeholder:text-muted-foreground/70"
        />
        {right}
      </span>
      {error ? (
        <p id={messageId} className="mt-1.5 flex items-start gap-1.5 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {error}
        </p>
      ) : hint ? (
        <div id={messageId} className="mt-1.5 text-xs text-muted-foreground">{hint}</div>
      ) : null}
      {capsLock && <p className="mt-1.5 text-xs font-medium text-amber-700" role="status">Caps Lock is on.</p>}
    </div>
  );
}

/** A message about the whole form (wrong password, offline, too many attempts), announced to screen readers. */
export function FormAlert({ message, tone = "error" }: { message: string | null; tone?: "error" | "success" }) {
  if (!message) return null;
  const Icon = tone === "error" ? AlertCircle : CheckCircle2;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm ring-1 ring-inset",
        tone === "error" ? "bg-destructive/5 text-destructive ring-destructive/20" : "bg-success-soft text-success ring-success/20",
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}
