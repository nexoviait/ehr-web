import { Link } from "react-router-dom";
import { CalendarCheck, CalendarClock, FileText, History, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { useUser } from "@/auth/AuthProvider";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import { BarList } from "@/components/charts/bar-list";
import { DailyColumnChart } from "@/components/charts/daily-column-chart";
import {
  AttentionCard, Chip, DashboardGrid, greeting, headerBtn, IconBadge, KpiRow, KpiTile, ListCard, ListRow, longDay, plural, rowBtn,
} from "@/components/dashboard";
import { UserAvatar } from "@/components/user-avatar";
import { useAdminStats, useAuditLogs, useStaffRequests } from "@/hooks/queries";
import { fmtDate } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/rules";
import { cn } from "@/lib/utils";

const ACTION_LABEL: Record<string, string> = { INSERT: "created", UPDATE: "updated", DELETE: "deleted", VIEW: "viewed", DOWNLOAD: "downloaded", LOOKUP_FAILED: "failed a code lookup on" };
/** Account events read as a whole phrase ("signed in"), not "<verb> a <record>". */
const ACCOUNT_EVENT: Record<string, string> = { LOGIN: "signed in", LOGIN_FAILED: "failed sign-in attempt", PASSWORD_CHANGED: "changed their password", PASSWORD_RESET: "reset their password" };

const recordType = (entity: string) => entity.replace(/_/g, " ").replace(/s$/, "");

/** The platform at a glance: people, care delivered, prescriptions, and work waiting for an administrator. */
export default function AdminDashboard() {
  const user = useUser();
  const stats = useAdminStats();
  const pending = useStaffRequests({ status: "pending", per_page: 5 });
  const activity = useAuditLogs({ per_page: 8 });
  const s = stats.data;
  const completed30 = s?.completed_daily.reduce((a, d) => a + d.count, 0) ?? 0;
  const waiting = pending.data?.data ?? [];

  function refresh() {
    void stats.refetch();
    void pending.refetch();
    void activity.refetch();
  }

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.name}`}
        subtitle={`${longDay()} · platform health, care delivered and work waiting for you`}
        action={
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Link to="/admin/staff" className={headerBtn.primary}><ShieldCheck className="h-4 w-4" /> Staff requests</Link>
            <button onClick={refresh} className={headerBtn.secondary}>
              <RefreshCw className={cn("h-4 w-4", (stats.isFetching || pending.isFetching || activity.isFetching) && "animate-spin")} /> Refresh
            </button>
          </div>
        }
      />

      <KpiRow>
        <KpiTile label="Registered users" loading={stats.isLoading} value={s?.users ?? 0} hint={s && `${s.patients} patients · ${s.doctors} doctors`} icon={Users} />
        <KpiTile label="Consultations, 7 days" loading={stats.isLoading} value={s?.appointments_completed_week ?? 0} hint={s && `${completed30} in the last 30 days`} icon={CalendarCheck} tone={s?.appointments_completed_week ? "good" : "neutral"} />
        <KpiTile label="Upcoming appointments" loading={stats.isLoading} value={s?.appointments_upcoming ?? 0} hint={s && `${s.appointments_total} appointments in total`} icon={CalendarClock} />
        <KpiTile label="Pending verifications" loading={stats.isLoading} value={s?.pending_staff_requests ?? 0} hint={s?.pending_staff_requests ? "Staff waiting for access" : "Nobody waiting"} icon={ShieldCheck} tone={s?.pending_staff_requests ? "warn" : "neutral"} />
      </KpiRow>

      {waiting.length > 0 && (
        <AttentionCard
          title="Staff waiting for access"
          summary={`${plural(s?.pending_staff_requests ?? waiting.length, "person", "people")} applied for a staff role. Check their credentials before they can see patient data.`}
        >
          {waiting.map((r) => (
            <ListRow
              key={r.id}
              lead={<UserAvatar name={r.user?.name ?? "?"} seed={r.user?.id} size="sm" />}
              title={<span className="flex items-center gap-2"><span className="truncate">{r.user?.name}</span><Chip tone="info">{ROLE_LABEL[r.role]}</Chip></span>}
              meta={`${r.user?.email} · applied ${fmtDate(r.created_at)}`}
              trailing={<Link to="/admin/staff" className={rowBtn.ghost}>Review</Link>}
            />
          ))}
        </AttentionCard>
      )}

      <DashboardGrid
        main={<>
          <Card>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-semibold">Completed consultations</h2>
                <p className="text-xs text-muted-foreground">Per day, last 30 days</p>
              </div>
              {s && <p className="text-sm text-muted-foreground"><span className="text-lg font-semibold tabular-nums text-foreground">{completed30}</span> total</p>}
            </div>
            {stats.isLoading || !s ? <Spinner /> : (
              <DailyColumnChart
                title="Completed consultations per day, last 30 days"
                integers
                valueFormat={(n) => String(n)}
                data={s.completed_daily.map((d) => ({ date: d.date, value: d.count, label: plural(d.count, "consultation") }))}
              />
            )}
          </Card>

          <ListCard
            title="Recent activity"
            sub="Latest entries in the audit log"
            action={<Link to="/admin/audit" className="text-sm font-medium text-primary hover:underline">Open audit log</Link>}
            loading={activity.isLoading}
            empty="No activity yet."
          >
            {(activity.data?.data ?? []).map((l) => (
              <ListRow
                key={l.id}
                lead={<IconBadge icon={History} />}
                title={<span className="font-normal">
                  <span className="font-medium">{l.actor?.name ?? (l.action === "LOGIN_FAILED" ? "Someone" : "System")}</span>{" "}
                  <span className="text-muted-foreground">{ACCOUNT_EVENT[l.action] ?? `${ACTION_LABEL[l.action] ?? l.action.toLowerCase()} a ${recordType(l.entity)}`}</span>
                  {l.patient && <> <span className="text-muted-foreground">for</span> <span className="font-medium">{l.patient.name}</span></>}
                </span>}
                meta={fmtDate(l.created_at)}
              />
            ))}
          </ListCard>
        </>}
        side={<>
          <Card>
            <h2 className="font-semibold">Prescriptions</h2>
            <p className="mb-4 text-xs text-muted-foreground">By current state</p>
            {s ? (
              <BarList
                items={[
                  { label: "Dispensed", value: s.prescriptions_dispensed },
                  { label: "Awaiting dispensing", value: s.prescriptions_issued_valid, hint: "Issued and still within 3 months" },
                  { label: "Expired, not dispensed", value: s.prescriptions_issued_expired, hint: "Older than 3 months; can no longer be dispensed" },
                ]}
              />
            ) : <Spinner />}
          </Card>

          <Card>
            <h2 className="font-semibold">Users by role</h2>
            <p className="mb-4 text-xs text-muted-foreground">A person can hold more than one role</p>
            {s ? (
              <>
                <BarList
                  total={s.users}
                  items={[
                    { label: "Patients", value: s.patients },
                    { label: "Doctors", value: s.doctors },
                    { label: "Pharmacists", value: s.pharmacists },
                    { label: "Lab technicians", value: s.lab_technicians },
                  ]}
                />
                <p className="mt-5 flex items-center gap-2 border-t border-border pt-4 text-sm text-muted-foreground">
                  <FileText className="h-4 w-4" aria-hidden /> <span className="font-semibold tabular-nums text-foreground">{s.records}</span> clinical records on file
                </p>
              </>
            ) : <Spinner />}
          </Card>
        </>}
      />
    </>
  );
}
