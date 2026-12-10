import { useState } from "react";
import { CheckCheck, Inbox } from "lucide-react";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import { NotificationItem, useOpenNotification } from "@/components/notifications";
import { Pagination } from "@/components/pagination";
import { useMarkAllRead, useNotifications } from "@/hooks/notifications";
import { cn } from "@/lib/utils";

/** Everything the signed-in person has been notified about, newest first. */
export default function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const query = useNotifications({ unread: unreadOnly, page, per_page: 20 });
  const markAll = useMarkAllRead();
  const open = useOpenNotification();
  const list = query.data?.data ?? [];
  const meta = query.data?.meta;
  const unread = meta?.unread ?? 0;

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Appointments, prescriptions, results and requests that concern you."
        action={unread > 0 ? (
          <button onClick={() => markAll.mutate()} disabled={markAll.isPending} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold hover:bg-muted disabled:opacity-60">
            <CheckCheck className="h-4 w-4" /> Mark all read
          </button>
        ) : undefined}
      />
      <Card className="mx-auto max-w-3xl overflow-hidden p-0">
        <div className="flex gap-1 border-b border-border p-2" role="tablist" aria-label="Show">
          {[{ key: false, label: "All" }, { key: true, label: `Unread${unread ? ` (${unread})` : ""}` }].map((t) => (
            <button key={String(t.key)} role="tab" aria-selected={unreadOnly === t.key} onClick={() => { setUnreadOnly(t.key); setPage(1); }}
              className={cn("h-9 rounded-lg px-3 text-sm font-medium", unreadOnly === t.key ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted")}>
              {t.label}
            </button>
          ))}
        </div>
        {query.isLoading ? <Spinner /> : list.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <Inbox className="mx-auto h-10 w-10 text-muted-foreground/60" aria-hidden />
            <p className="mt-3 font-medium">{unreadOnly ? "Nothing unread" : "No notifications yet"}</p>
            <p className="mt-1 text-sm text-muted-foreground">You'll be told here when something needs your attention.</p>
          </div>
        ) : (
          <div className="divide-y divide-border">{list.map((n) => <NotificationItem key={n.id} n={n} onOpen={open} />)}</div>
        )}
        {meta && meta.last_page > 1 && (
          <div className="flex justify-center border-t border-border px-4 py-3"><Pagination meta={meta} onPage={setPage} /></div>
        )}
      </Card>
    </>
  );
}
