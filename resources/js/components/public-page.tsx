import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { BrandLogo } from "@/components/site";
import { useSite } from "@/hooks/site";

/**
 * Footer links on public pages. /delete-account is left out on purpose: it is only for the app-store
 * listing, and deleting itself happens in Profile → Security after signing in.
 */
export const publicLinks = [
  { to: "/terms", label: "Terms & Conditions" },
  { to: "/privacy-policy", label: "Privacy Policy" },
] as const;

/** The date the current terms and privacy policy took effect. */
export const POLICY_DATE = "19 December 2026";

export function PublicLayout({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  const site = useSite().data;
  const name = site?.site_name ?? "EHR-BD";

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-card/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
          <Link to="/" aria-label={`${name} home`} className="min-w-0"><BrandLogo /></Link>
          <Link to="/login" className="shrink-0 rounded-lg px-3 py-2 text-sm font-semibold text-primary hover:bg-primary/5">Sign in</Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-7 sm:px-6 sm:py-10 lg:py-14">
        <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl lg:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-muted-foreground sm:text-base">{subtitle}</p>}
        <div className="mt-6 space-y-7 leading-relaxed sm:mt-8 sm:space-y-8">{children}</div>
      </main>

      <footer className="border-t border-border bg-card pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 px-4 py-6 text-center text-sm text-muted-foreground sm:flex-row sm:justify-between sm:px-6 sm:text-left">
          <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2">
            {publicLinks.map((l) => <Link key={l.to} to={l.to} className="hover:text-foreground">{l.label}</Link>)}
          </nav>
          <p>© {new Date().getFullYear()} {name}</p>
        </div>
      </footer>
    </div>
  );
}

/** Anchor id for a section title ("4. Who can see it" → "who-can-see-it"). */
const slug = (title: string) => title.replace(/^\d+\.\s*/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** A numbered or plain section of a policy page; `h3` inside it is a sub-heading. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section id={slug(title)} className="scroll-mt-24">
      <h2 className="text-base font-bold sm:text-lg">{title}</h2>
      {/* Justified, with hyphenation so narrow phone columns don't open wide gaps between words. */}
      <div className="mt-2 space-y-3 text-justify text-sm text-foreground/85 hyphens-auto [overflow-wrap:anywhere] sm:text-[15px] [&_h3]:!mt-5 [&_h3]:text-left [&_h3]:font-semibold [&_h3]:text-foreground [&_li]:pl-1 [&_ul>li]:ml-5 [&_ul>li]:list-disc [&_ul]:space-y-1.5">{children}</div>
    </section>
  );
}

/** A short plain-language summary at the top of a policy. */
export function Summary({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4 text-justify text-sm leading-relaxed hyphens-auto sm:p-5 sm:text-[15px] [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:mt-2 [&_ul]:space-y-1.5">
      {children}
    </div>
  );
}

/** Table of contents linking to each Section by its title. */
export function Contents({ items }: { items: string[] }) {
  return (
    <nav aria-label="Contents" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Contents</p>
      <ol className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
        {items.map((t) => <li key={t}><a href={`#${slug(t)}`} className="text-foreground/80 hover:text-primary">{t}</a></li>)}
      </ol>
    </nav>
  );
}

/** How to reach the clinic, from Settings; shown at the end of each policy. */
export function ContactDetails() {
  const site = useSite().data;
  const org = site?.clinic_name ?? site?.site_name ?? "EHR-BD";
  return (
    <ul>
      <li><strong>{org}</strong></li>
      {site?.address && <li>Address: {site.address}</li>}
      {site?.email && <li>Email: <a className="text-primary" href={`mailto:${site.email}`}>{site.email}</a></li>}
      {(site?.phone ?? site?.help_desk_phone) && <li>Phone: {site?.phone ?? site?.help_desk_phone}</li>}
      {site?.website && <li>Website: <a className="text-primary" href={site.website}>{site.website}</a></li>}
    </ul>
  );
}
