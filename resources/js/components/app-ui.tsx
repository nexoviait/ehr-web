import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Check, ChevronDown, FlaskConical, HeartPulse, LoaderCircle, LogOut, MoreHorizontal, Phone, Pill as PillIcon, ShieldCheck, Stethoscope, type LucideIcon } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { Pagination } from "@/components/pagination";
import { NotificationBell } from "@/components/notifications";
import { BrandLogo } from "@/components/site";
import { UserAvatar } from "@/components/user-avatar";
import { useSite } from "@/hooks/site";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/api";

export type Status = "HEALTHY" | "ABNORMAL" | "READY" | "PENDING" | "CRITICAL" | "ACTIVE" | "UPCOMING" | "NORMAL";

export function Logo({ compact = false }: { compact?: boolean }) {
  return <BrandLogo compact={compact} />;
}

export type NavItem = { to: string; label: string; icon: LucideIcon; exact?: boolean };

const PORTALS: Record<Role, { label: string; icon: LucideIcon }> = {
  admin: { label: "Administration", icon: ShieldCheck },
  doctor: { label: "Doctor", icon: Stethoscope },
  pharmacy: { label: "Pharmacy", icon: PillIcon },
  lab: { label: "Laboratory", icon: FlaskConical },
  patient: { label: "My health", icon: HeartPulse },
};

/** Lets one account move between the portals it may open (e.g. an administrator into Pharmacy or Lab). */
function PortalSwitcher({ portals, current }: { portals: Role[]; current: Role }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  const Current = PORTALS[current].icon;
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-semibold hover:bg-muted"
      >
        <Current className="h-4 w-4 text-primary" aria-hidden />
        <span className="hidden sm:inline">{PORTALS[current].label}</span>
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
        <span className="sr-only">Switch portal</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-xl border border-border bg-card p-1 shadow-soft">
          <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Switch portal</p>
          {portals.map((p) => {
            const { label, icon: Icon } = PORTALS[p];
            return (
              <Link key={p} to={`/${p}`} role="menuitem" className={cn("flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-muted", p === current && "font-semibold text-primary")}>
                <Icon className="h-4 w-4" aria-hidden />
                <span className="flex-1">{label}</span>
                {p === current && <Check className="h-4 w-4" aria-hidden />}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** A titled block of sidebar links (an administrator's sidebar has one per portal). */
export type NavGroup = { label: string; items: NavItem[] };

const OPEN_GROUPS_KEY = "ehr.sidebar-open";

/**
 * Every portal's pages in collapsible sections. The section holding the current page is always
 * open; which other sections are open is remembered.
 */
function GroupedNav({ groups }: { groups: NavGroup[] }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(OPEN_GROUPS_KEY) ?? "[]"); } catch { return []; }
  });
  const holds = (g: NavGroup) => g.items.some((n) => (n.exact ? pathname === n.to : pathname === n.to || pathname.startsWith(`${n.to}/`)));
  const toggle = (label: string) => setOpen((o) => {
    const next = o.includes(label) ? o.filter((l) => l !== label) : [...o, label];
    localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(next));
    return next;
  });

  return (
    // Scrolls with the wheel or touch; the bar itself stays hidden.
    <nav className="-mx-2 mt-6 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="All portals">
      {groups.map((g) => {
        const active = holds(g);
        const expanded = active || open.includes(g.label);
        return (
          <div key={g.label}>
            <button
              type="button"
              onClick={() => toggle(g.label)}
              aria-expanded={expanded}
              disabled={active}
              className={cn(
                "flex w-full items-center justify-between rounded-lg px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground disabled:cursor-default",
                active && "text-primary hover:text-primary",
              )}
            >
              {g.label}
              {!active && <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} aria-hidden />}
            </button>
            {expanded && (
              <div className="mb-1 flex flex-col gap-0.5">
                {g.items.map((n) => (
                  <NavLink
                    key={n.to}
                    to={n.to}
                    end={!!n.exact}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-3 rounded-xl px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                        isActive && "!bg-sidebar-accent !text-sidebar-accent-foreground font-semibold",
                      )
                    }
                  >
                    <n.icon className="h-4 w-4" />
                    {n.label}
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export function AppShell({ nav, groups, user, children, portals = [], current }: {
  nav: NavItem[];
  /** Replaces the sidebar with every portal's pages, in sections (administrators). The bottom bar keeps `nav`. */
  groups?: NavGroup[];
  user: { id?: string; name: string; role: string; avatar?: string | null };
  children: ReactNode;
  /** Portals this account can open; the switcher shows when there is more than one. */
  portals?: Role[];
  current?: Role;
}) {
  const { logout } = useAuth();
  const site = useSite().data;

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar p-5 lg:flex">
        <Logo compact />
        {groups ? <GroupedNav groups={groups} /> : (
        <nav className="mt-10 flex flex-1 flex-col gap-1">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={!!n.exact}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                  isActive && "!bg-sidebar-accent !text-sidebar-accent-foreground font-semibold",
                )
              }
            >
              <n.icon className="h-5 w-5" />
              {n.label}
            </NavLink>
          ))}
        </nav>
        )}
        {!groups && (site?.help_desk_title || site?.help_desk_phone) && (
          <div className="rounded-2xl bg-gradient-primary p-4 text-primary-foreground">
            <p className="text-xs font-semibold uppercase tracking-wider opacity-80">Help desk</p>
            {site.help_desk_title && <p className="mt-1 text-sm font-semibold">{site.help_desk_title}</p>}
            {site.help_desk_phone && (
              <a href={`tel:${site.help_desk_phone.replace(/[^\d+]/g, "")}`} className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-2 hover:underline">
                <Phone className="h-3.5 w-3.5" aria-hidden />{site.help_desk_phone}
              </a>
            )}
          </div>
        )}
        <button
          onClick={() => void logout()}
          className="mt-3 flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <LogOut className="h-5 w-5" /> Sign out
        </button>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-border bg-card/85 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-8">
            <div className="lg:hidden"><Logo compact /></div>
            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              {/* With every portal in the sidebar, the switcher is only needed on small screens. */}
              {current && portals.length > 1 && <div className={cn(groups && "lg:hidden")}><PortalSwitcher portals={portals} current={current} /></div>}
              <NotificationBell />
              <div className="flex items-center gap-3">
                <UserAvatar name={user.name} url={user.avatar} seed={user.id} />
                <div className="hidden leading-tight sm:block">
                  <p className="text-sm font-semibold">{user.name}</p>
                  <p className="text-xs text-muted-foreground">{user.role}</p>
                </div>
              </div>
              <button onClick={() => void logout()} className="grid h-10 w-10 place-items-center rounded-full hover:bg-muted lg:hidden" aria-label="Sign out">
                <LogOut className="h-5 w-5" />
              </button>
            </div>
          </div>
        </header>
        {/* Bottom padding keeps the last row clear of the mobile tab bar and the iPhone home indicator. */}
        <main className="mx-auto max-w-7xl px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-8 sm:pt-8 lg:pb-12">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        {(nav.length > 5 ? nav.slice(0, 4) : nav).map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={!!n.exact}
            className={({ isActive }) =>
              cn("flex flex-1 flex-col items-center gap-1 py-3 text-[10px] font-medium uppercase tracking-wide text-muted-foreground", isActive && "!text-primary")
            }
          >
            <n.icon className="h-5 w-5" />
            {n.label}
          </NavLink>
        ))}
              {nav.length > 5 && <MoreMenu items={nav.slice(4)} />}
      </nav>
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {/* Long titles (e.g. a full name on a phone) wrap instead of being cut off. */}
        <h1 className="text-balance break-words text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-2xl border border-border bg-card p-5 shadow-soft", className)}>{children}</div>;
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-4">
      <h2 className="text-lg font-semibold sm:text-xl">{title}</h2>
      {action}
    </div>
  );
}

export function Pill({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary">{children}</span>;
}

export function StatusBadge({ status }: { status: Status }) {
  const good = ["HEALTHY", "READY", "ACTIVE", "UPCOMING", "NORMAL"].includes(status);
  const cls = good ? "bg-success-soft text-success" : status === "PENDING" ? "bg-warning-soft text-warning" : "bg-primary-soft text-primary";
  return <span className={cn("rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wide", cls)}>{status}</span>;
}

export function PrimaryButton({ className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...p}
      className={cn(
        "inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 font-semibold text-primary-foreground shadow-primary transition hover:bg-primary-deep disabled:opacity-60",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <Card className="py-10 text-center text-sm text-muted-foreground">{children}</Card>;
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-sm text-muted-foreground">
      <LoaderCircle className="h-5 w-5 animate-spin text-primary" /> {label}
    </div>
  );
}

/** Renders loading / error / content for a query result. */
export function QueryState<T>({ query, children }: { query: { data: T | undefined; isLoading: boolean; isError: boolean; refetch: () => unknown }; children: (data: T) => ReactNode }) {
  if (query.isLoading) return <Spinner />;
  if (query.isError || query.data === undefined) {
    return (
      <Empty>
        Could not load this data.{" "}
        <button className="font-semibold text-primary" onClick={() => void query.refetch()}>Try again</button>
      </Empty>
    );
  }
  return <>{children(query.data)}</>;
}

export const inputCls = "h-12 w-full rounded-xl bg-muted px-4 outline-none focus:ring-2 focus:ring-ring/40";
export const textareaCls = "w-full rounded-xl bg-muted p-4 outline-none focus:ring-2 focus:ring-ring/40";

export function FormField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

/** Result count plus numbered pages for a server-paginated list; renders nothing for a single page. */
export function Pager({ meta, onPage }: { meta?: { current_page: number; last_page: number; total: number; per_page?: number }; onPage: (page: number) => void }) {
  if (!meta || meta.last_page <= 1) return null;
  const per = meta.per_page ?? 0;
  const first = (meta.current_page - 1) * per + 1;
  const last = Math.min(meta.current_page * per, meta.total);
  return (
    <div className="mt-4 flex flex-col items-center justify-between gap-3 text-sm sm:flex-row">
      <p className="text-muted-foreground">{per ? <>Showing <span className="font-medium text-foreground">{first}–{last}</span> of </> : null}<span className="font-medium text-foreground">{meta.total}</span>{per ? "" : " total"}</p>
      <Pagination meta={meta} onPage={onPage} />
    </div>
  );
}

/** Phone bottom bar overflow: the portal's remaining pages in a sheet. */
function MoreMenu({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const active = items.some((n) => pathname.startsWith(n.to));
  useEffect(() => setOpen(false), [pathname]);

  return (
    <>
      <button onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}
        className={cn("flex flex-1 flex-col items-center gap-1 py-3 text-[10px] font-medium uppercase tracking-wide text-muted-foreground", active && "!text-primary")}>
        <MoreHorizontal className="h-5 w-5" />
        More
      </button>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="More pages">
          <button className="absolute inset-0 bg-foreground/30" aria-label="Close menu" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-card p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-soft">
            <span className="mx-auto mb-2 block h-1 w-10 rounded-full bg-border" aria-hidden />
            {items.map((n) => (
              <NavLink key={n.to} to={n.to} end={!!n.exact}
                className={({ isActive }) => cn("flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium", isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : "hover:bg-muted")}>
                <n.icon className="h-5 w-5" /> {n.label}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
