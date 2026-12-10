import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, CalendarDays, CheckCheck, FlaskConical, Inbox, Pill, RotateCw, ShieldCheck, Syringe, type LucideIcon } from "lucide-react";
import { useSite } from "@/hooks/site";
import { useMarkAllRead, useMarkRead, useNotifications, type AppNotification, type Tone } from "@/hooks/notifications";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  appointment: CalendarDays, prescription: Pill, renewal: RotateCw, report: FlaskConical, staff: ShieldCheck, vaccine: Syringe,
};
const TONES: Record<Tone, string> = {
  info: "bg-sky-50 text-sky-700", good: "bg-emerald-50 text-emerald-700", warn: "bg-amber-50 text-amber-700", bad: "bg-rose-50 text-rose-700",
};

/** "just now", "5 min ago", "3 h ago", "yesterday", then a date. */
export function timeAgo(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  if (hours < 48) return "yesterday";
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** One notification row: icon by kind, colour by tone, unread dot. */
export function NotificationItem({ n, onOpen, compact = false }: { n: AppNotification; onOpen: (n: AppNotification) => void; compact?: boolean }) {
  const Icon = ICONS[n.kind.split(".")[0]] ?? Bell;
  const unread = !n.read_at;
  return (
    <button type="button" onClick={() => onOpen(n)} className={cn("flex w-full gap-3 text-left transition-colors hover:bg-muted/60", compact ? "px-4 py-3" : "px-5 py-4", unread && "bg-primary-soft/30")}>
      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", TONES[n.tone] ?? TONES.info)}><Icon className="h-4 w-4" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm", unread ? "font-semibold" : "font-medium text-foreground/80")}>{n.title}</span>
        {n.body && <span className={cn("block text-xs text-muted-foreground", compact && "line-clamp-2")}>{n.body}</span>}
        <span className="mt-0.5 block text-[11px] text-muted-foreground">{timeAgo(n.created_at)}</span>
      </span>
      {unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
    </button>
  );
}

/** Opening a notification marks it read and goes where it points. */
export function useOpenNotification(after?: () => void) {
  const markRead = useMarkRead();
  const navigate = useNavigate();
  return (n: AppNotification) => {
    if (!n.read_at) markRead.mutate(n.id);
    after?.();
    if (n.url) navigate(n.url);
  };
}

/** Header bell: unread count, a panel with the latest, and the count in the tab title. */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const portal = `/${pathname.split("/")[1] || ""}`;
  const query = useNotifications({ per_page: 8 });
  const markAll = useMarkAllRead();
  const openOne = useOpenNotification(() => setOpen(false));
  const unread = query.data?.meta.unread ?? 0;
  const list = query.data?.data ?? [];
  const siteName = useSite().data?.site_name;

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  // "(3) EHR-BD" in the browser tab while something is unread.
  useEffect(() => {
    const base = siteName ?? document.title.replace(/^\(\d+\+?\)\s*/, "");
    document.title = unread ? `(${unread > 99 ? "99+" : unread}) ${base}` : base;
  }, [unread, siteName]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative grid h-10 w-10 place-items-center rounded-full hover:bg-muted"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold tabular-nums text-primary-foreground ring-2 ring-card">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div role="dialog" aria-label="Notifications" className="fixed inset-x-2 top-16 z-40 overflow-hidden rounded-2xl border border-border bg-card shadow-soft sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <p className="font-semibold">Notifications{unread > 0 && <span className="ml-1.5 rounded-full bg-primary-soft px-2 py-0.5 text-xs text-primary">{unread} new</span>}</p>
            {unread > 0 && (
              <button type="button" onClick={() => markAll.mutate()} disabled={markAll.isPending} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-50">
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[min(28rem,70vh)] divide-y divide-border overflow-y-auto">
            {query.isLoading ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">Loading…</p>
            ) : list.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Inbox className="mx-auto h-8 w-8 text-muted-foreground/60" aria-hidden />
                <p className="mt-2 text-sm font-medium">You're all caught up</p>
                <p className="text-xs text-muted-foreground">Appointments, results and requests show up here.</p>
              </div>
            ) : list.map((n) => <NotificationItem key={n.id} n={n} onOpen={openOne} compact />)}
          </div>
          <Link to={`${portal}/notifications`} className="block border-t border-border px-4 py-3 text-center text-sm font-medium text-primary hover:bg-muted/50">View all notifications</Link>
        </div>
      )}
    </div>
  );
}
