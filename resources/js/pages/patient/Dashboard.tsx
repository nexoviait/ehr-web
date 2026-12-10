import { Link } from "react-router-dom";
import { AlertTriangle, CalendarDays, CalendarPlus, Clock, Droplet, FileText, FlaskConical, Pill, Stethoscope, Syringe } from "lucide-react";
import { useUser } from "@/auth/AuthProvider";
import { BodyMap } from "@/components/body-map/BodyMap";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import {
  AttentionCard, CardHead, Chip, clinicDate, clinicDayNumber, clinicTime, DashboardGrid, DateBadge, greeting, headerBtn, IconBadge, KpiRow, KpiTile,
  ListCard, ListRow, longDay, plural,
} from "@/components/dashboard";
import { RecentRecords } from "@/components/recent-records";
import { dueVaccinations, NextDose } from "@/components/vaccinations";
import { fmtClinicDay } from "@/components/validity-badge";
import { useAppointments, usePatient } from "@/hooks/queries";
import { useActingPatient } from "@/lib/acting-patient";
import { cn } from "@/lib/utils";
import type { Prescription, TestReport } from "@/types/api";

const SOON_DAYS = 14;
const abnormalCount = (t: TestReport) => t.results?.filter((r) => r.flag === "low" || r.flag === "high").length ?? 0;
const daysLeft = (rx: Prescription) => Math.max(0, Math.ceil((new Date(rx.expires_at).getTime() - Date.now()) / 86_400_000));

/** The patient's own health at a glance: next visit, medicines to collect, results and profile. */
export default function PatientDashboard() {
  const user = useUser();
  const acting = useActingPatient();
  // Only visits that have not started yet; the API returns them soonest first.
  const upcoming = useAppointments({ status: ["requested", "confirmed"], ...acting.scope, when: "upcoming", per_page: 4 });
  const record = usePatient(acting.id);
  const data = record.data;
  const profile = data?.profile ?? (acting.self ? user.profile : null);
  const name = acting.self ? user.name : data?.name ?? "Patient";

  const prescriptions = data?.prescriptions ?? [];
  const reports = data?.test_reports ?? [];
  const active = prescriptions.filter((p) => p.status === "issued" && !p.is_expired);
  const expiringSoon = active.filter((p) => daysLeft(p) <= SOON_DAYS);
  const upcomingList = upcoming.data?.data ?? [];
  const next = upcomingList[0];
  const latest = reports[0];
  const latestAbnormal = latest ? abnormalCount(latest) : 0;
  const vaccinesDue = dueVaccinations(data?.vaccinations, 30);

  return (
    <>
      <PageHeader
        title={acting.self ? `${greeting()}, ${name}` : name}
        subtitle={`${longDay()}${next ? ` · next visit ${clinicDate(next.scheduled_at)}` : ""}`}
        action={
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Link to="/patient/appointments" className={headerBtn.primary}><CalendarPlus className="h-4 w-4" /> Book appointment</Link>
            <Link to="/patient/records" className={headerBtn.secondary}><FileText className="h-4 w-4" /> {acting.self ? "My records" : "Records"}</Link>
          </div>
        }
      />

      {/* Medical alerts: what any clinician should see first. */}
      {(profile?.allergies || profile?.chronic_conditions) && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl bg-rose-50 px-5 py-4 text-sm text-rose-900 ring-1 ring-inset ring-rose-600/20">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden />
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            {profile?.allergies && <p><span className="font-semibold">Allergies:</span> {profile.allergies}</p>}
            {profile?.chronic_conditions && <p><span className="font-semibold">Conditions:</span> {profile.chronic_conditions}</p>}
          </div>
        </div>
      )}

      <KpiRow>
        <KpiTile
          label="Next appointment"
          loading={upcoming.isLoading}
          value={next ? clinicDate(next.scheduled_at) : "None"}
          hint={next ? `${clinicTime(next.scheduled_at)} · ${next.doctor.name}` : <Link to="/patient/appointments" className="font-medium text-primary hover:underline">Book a consultation</Link>}
          icon={CalendarDays}
          tone={next ? (next.status === "confirmed" ? "good" : "warn") : "neutral"}
        />
        <KpiTile
          label="Medicines to collect"
          loading={record.isLoading}
          value={active.length}
          hint={expiringSoon.length ? `${expiringSoon.length} expiring within ${SOON_DAYS} days` : "Valid for 3 months from issue"}
          icon={Pill}
          tone={expiringSoon.length ? "warn" : active.length ? "good" : "neutral"}
        />
        <KpiTile
          label="Test reports"
          loading={record.isLoading}
          value={reports.length}
          hint={latest ? `Latest: ${latest.test_name}${latestAbnormal ? ` · ${latestAbnormal} abnormal` : ""}` : "None yet"}
          icon={FlaskConical}
          tone={latestAbnormal ? "bad" : "neutral"}
        />
        <KpiTile
          label="Blood group"
          loading={record.isLoading}
          value={profile?.blood_group || "—"}
          hint={profile?.blood_group ? "From your profile" : <Link to="/patient/profile" className="font-medium text-primary hover:underline">Add to profile</Link>}
          icon={Droplet}
        />
      </KpiRow>

      {expiringSoon.length > 0 && (
        <AttentionCard
          title="Collect your medicines soon"
          summary={`${plural(expiringSoon.length, "prescription")} will expire within ${SOON_DAYS} days. After that the pharmacy can't dispense it and you'll need to ask your doctor to renew.`}
        >
          {expiringSoon.map((rx) => (
            <ListRow
              key={rx.id}
              lead={<IconBadge icon={Pill} tone="warn" />}
              title={rx.items.map((i) => i.medication).join(", ")}
              meta={`${rx.doctor?.name ?? "Your doctor"} · code ${rx.code} · expires ${fmtClinicDay(rx.expires_at)}`}
              trailing={<Chip tone={daysLeft(rx) <= 3 ? "bad" : "warn"}>{daysLeft(rx) === 0 ? "Last day" : `${plural(daysLeft(rx), "day")} left`}</Chip>}
            />
          ))}
        </AttentionCard>
      )}

      {vaccinesDue.length > 0 && (
        <AttentionCard
          title={vaccinesDue.length === 1 ? "A vaccine dose is due" : "Vaccine doses are due"}
          summary={<>Book the dose at an EPI centre or your clinic, then add it under <Link to="/patient/records" className="font-semibold underline">Medical Records → Vaccinations</Link>.</>}
        >
          {vaccinesDue.map((v) => (
            <ListRow key={v.id} lead={<IconBadge icon={Syringe} tone="warn" />} title={`${v.vaccine}${v.dose ? ` · after ${v.dose}` : ""}`} meta={<NextDose v={v} />} />
          ))}
        </AttentionCard>
      )}

      <DashboardGrid
        main={<>
          <ListCard
            title="Upcoming appointments"
            sub="Soonest first"
            action={<Link to="/patient/appointments" className="text-sm font-medium text-primary hover:underline">Manage</Link>}
            loading={upcoming.isLoading}
            empty={<>No upcoming appointments. <Link to="/patient/appointments" className="font-medium text-primary hover:underline">Book a consultation</Link></>}
          >
            {upcomingList.map((a) => (
              <ListRow
                key={a.id}
                lead={<DateBadge top={new Date(a.scheduled_at).toLocaleDateString(undefined, { month: "short" })} day={clinicDayNumber(a.scheduled_at)} />}
                title={<span className="flex items-center gap-1.5"><Stethoscope className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /><span className="truncate">{a.doctor.name}</span></span>}
                meta={<><Clock className="mr-1 inline h-3.5 w-3.5" aria-hidden />{clinicTime(a.scheduled_at)} · {a.reason}</>}
                trailing={a.status === "confirmed" ? <Chip tone="good">Confirmed</Chip> : <Chip tone="warn"><span className="sm:hidden">Pending</span><span className="hidden sm:inline">Awaiting confirmation</span></Chip>}
              />
            ))}
          </ListCard>

          <RecentRecords prescriptions={prescriptions} reports={reports} notes={data?.records} patientName={name} loading={record.isLoading} />
        </>}
        side={<>
          {record.isLoading ? <Card><Spinner /></Card> : <BodyMap compact records={data?.records} reports={reports} />}

          <Card className="overflow-hidden p-0">
            <CardHead title="Health profile" sub="Shown to your doctors" action={<Link to="/patient/profile" className="text-sm font-medium text-primary hover:underline">Edit</Link>} />
            <dl className="divide-y divide-border border-t border-border px-5 text-sm">
              <Row label="Blood group" value={profile?.blood_group} />
              <Row label="Allergies" value={profile?.allergies} />
              <Row label="Conditions" value={profile?.chronic_conditions} />
              <Row label="Medicines" value={profile?.current_medications} />
              <Row label="Emergency" value={[profile?.emergency_contact_name, profile?.emergency_contact_phone].filter(Boolean).join(" · ")} />
            </dl>
          </Card>
        </>}
      />
    </>
  );
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="grid grid-cols-[100px_1fr] gap-3 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("font-medium", !value && "font-normal text-muted-foreground")}>{value || "Not recorded"}</dd>
    </div>
  );
}
