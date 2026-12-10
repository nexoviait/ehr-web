import { useDeferredValue, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CalendarClock, CalendarOff, RotateCcw, Search, Settings2, Stethoscope, UserCog, UserPlus } from "lucide-react";
import { CreateUserDialog } from "@/components/admin/user-dialogs";
import { Card, PageHeader, PrimaryButton, Spinner } from "@/components/app-ui";
import { Dialog } from "@/components/dialog";
import { ScheduleEditor } from "@/components/schedule-editor";
import { UserAvatar } from "@/components/user-avatar";
import { useAdminDoctors, useDepartments, useUpdateDoctorProfileFor } from "@/hooks/queries";
import { fmtSlot } from "@/lib/clinic-time";
import { cn } from "@/lib/utils";
import type { AdminDoctor, WeeklySchedule } from "@/types/api";

const ORDER = [6, 0, 1, 2, 3, 4, 5]; // Saturday first
const SHORT: Record<number, string> = { 0: "Sun", 1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat" };
const controlCls = "h-10 rounded-lg border border-border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring/40";

/** "Sat–Wed", "Sun, Tue, Thu" — consecutive working days collapse into ranges. */
export function formatDays(weekdays: number[]) {
  const on = ORDER.filter((d) => weekdays.includes(d));
  if (!on.length) return "No working days";
  const groups: number[][] = [];
  for (const d of on) {
    const last = groups[groups.length - 1];
    if (last && ORDER.indexOf(d) === ORDER.indexOf(last[last.length - 1]) + 1) last.push(d);
    else groups.push([d]);
  }
  return groups.map((g) => (g.length > 2 ? `${SHORT[g[0]]}–${SHORT[g[g.length - 1]]}` : g.map((d) => SHORT[d]).join(", "))).join(", ");
}

function hoursOf(s: WeeklySchedule) {
  if (!s.days.length) return "";
  const first = s.days[0];
  const same = s.days.every((d) => d.start === first.start && d.end === first.end);
  return same ? `${fmtSlot(first.start)} – ${fmtSlot(first.end)}` : "Hours vary by day";
}

export default function AdminDoctors() {
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [managing, setManaging] = useState<AdminDoctor | null>(null);
  const [adding, setAdding] = useState(false);
  const term = useDeferredValue(search.trim());
  const departments = useDepartments();
  const doctors = useAdminDoctors({ search: term, department });
  const rows = doctors.data ?? [];

  // Keep the open panel in sync with refreshed data after a save.
  useEffect(() => {
    if (managing) setManaging(rows.find((d) => d.id === managing.id) ?? managing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctors.data]);

  return (
    <>
      <PageHeader
        title="Doctors"
        subtitle="Professional details and consultation hours. Patients can only book within a doctor's hours."
        action={<button onClick={() => setAdding(true)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-primary hover:bg-primary-deep"><UserPlus className="h-4 w-4" /> Add doctor</button>}
      />
      <CreateUserDialog open={adding} onClose={() => setAdding(false)} defaultRoles={["doctor"]} />

      <Card className="overflow-hidden p-0">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email, degree or hospital…" aria-label="Search doctors" className={cn(controlCls, "w-full pl-9")} />
          </div>
          <select value={department} onChange={(e) => setDepartment(e.target.value)} className={controlCls} aria-label="Department">
            <option value="">All departments</option>
            {(departments.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          {(search || department) && (
            <button onClick={() => { setSearch(""); setDepartment(""); }} className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
          )}
        </div>

        <div className="relative overflow-x-auto">
          {doctors.isFetching && !doctors.isLoading && <div className="absolute inset-x-0 top-0 h-0.5 animate-pulse bg-primary" />}
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3">Doctor</th>
                <th scope="col" className="px-4 py-3">Department</th>
                <th scope="col" className="px-4 py-3">Consultation hours</th>
                <th scope="col" className="w-28 px-4 py-3">Leave</th>
                <th scope="col" className="w-28 px-4 py-3 text-right"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {doctors.isLoading && <tr><td colSpan={5}><Spinner /></td></tr>}
              {!doctors.isLoading && rows.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-14 text-center">
                  <Stethoscope className="mx-auto h-8 w-8 text-muted-foreground" />
                  <p className="mt-2 font-medium">{search || department ? "No doctors match" : "No doctors yet"}</p>
                  <p className="mt-1 text-sm text-muted-foreground">Doctors appear here once their staff request is approved.</p>
                </td></tr>
              )}
              {rows.map((d) => (
                <tr key={d.id} className="cursor-pointer align-top transition-colors hover:bg-muted/40" onClick={() => setManaging(d)}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <UserAvatar name={d.name} url={d.avatar_url} seed={d.id} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{d.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{[d.designation, d.qualifications].filter(Boolean).join(" · ") || d.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">{d.department?.name ?? <span className="text-muted-foreground">Not set</span>}</td>
                  <td className="px-4 py-3">
                    <p className="flex items-center gap-1.5 font-medium"><CalendarClock className="h-4 w-4 text-muted-foreground" />{formatDays(d.schedule.days.map((x) => x.weekday))}</p>
                    <p className="text-xs text-muted-foreground">
                      {hoursOf(d.schedule)}{d.schedule.days.length ? ` · ${d.schedule.slot_minutes} min` : ""}
                      {!d.schedule.custom && <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase">Clinic default</span>}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    {d.upcoming_time_off > 0
                      ? <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20"><CalendarOff className="h-3 w-3" />{d.upcoming_time_off} upcoming</span>
                      : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={(e) => { e.stopPropagation(); setManaging(d); }} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-muted">
                      <Settings2 className="h-3.5 w-3.5" /> Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-border px-4 py-3 text-sm text-muted-foreground">{rows.length} doctor{rows.length === 1 ? "" : "s"}</div>
      </Card>

      <Dialog open={!!managing} onClose={() => setManaging(null)} variant="right" className="max-w-3xl" title={managing?.name ?? ""} description={managing?.email}>
        {managing && <ManagePanel doctor={managing} />}
      </Dialog>
    </>
  );
}

function ManagePanel({ doctor }: { doctor: AdminDoctor }) {
  const [tab, setTab] = useState<"schedule" | "professional">("schedule");
  const tabs = [
    { key: "schedule" as const, label: "Schedule", icon: CalendarClock },
    { key: "professional" as const, label: "Professional", icon: UserCog },
  ];

  return (
    <div>
      <div className="-mx-6 -mt-5 mb-5 flex gap-1 border-b border-border px-6" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn("-mb-px flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium", tab === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            <t.icon className="h-4 w-4" /> {t.label}
          </button>
        ))}
      </div>
      {tab === "schedule" ? <ScheduleEditor doctorId={doctor.id} /> : <ProfessionalAdminForm doctor={doctor} />}
    </div>
  );
}

function ProfessionalAdminForm({ doctor }: { doctor: AdminDoctor }) {
  const departments = useDepartments();
  const save = useUpdateDoctorProfileFor(doctor.id);
  const [form, setForm] = useState({
    department_id: doctor.department?.id ?? "",
    specialization: doctor.specialization ?? "",
    qualifications: doctor.qualifications ?? "",
    designation: doctor.designation ?? "",
    workplace: doctor.workplace ?? "",
    experience_years: doctor.experience_years != null ? String(doctor.experience_years) : "",
    bmdc_number: doctor.bmdc_number ?? "",
    bio: doctor.bio ?? "",
  });
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const input = "h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30";

  function submit(e: FormEvent) {
    e.preventDefault();
    const text = (v: string) => (v.trim() === "" ? null : v.trim());
    save.mutate({
      department_id: form.department_id || null,
      specialization: text(form.specialization), qualifications: text(form.qualifications), designation: text(form.designation),
      workplace: text(form.workplace), experience_years: form.experience_years === "" ? null : Number(form.experience_years),
      bmdc_number: text(form.bmdc_number), bio: text(form.bio),
    });
  }

  const field = (label: string, el: ReactNode, wide = false) => (
    <label className={cn("block text-sm", wide && "sm:col-span-2")}><span className="mb-1.5 block font-medium">{label}</span>{el}</label>
  );

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {field("Department", (
        <select value={form.department_id} onChange={(e) => set("department_id", e.target.value)} className={input}>
          <option value="">Select department…</option>
          {(departments.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name} · {d.name_bn}</option>)}
        </select>
      ))}
      {field("Specialty", <input value={form.specialization} onChange={(e) => set("specialization", e.target.value)} maxLength={200} className={input} />)}
      {field("Qualifications", <input value={form.qualifications} onChange={(e) => set("qualifications", e.target.value)} maxLength={300} className={input} placeholder="MBBS, FCPS…" />)}
      {field("Designation", <input value={form.designation} onChange={(e) => set("designation", e.target.value)} maxLength={150} className={input} />)}
      {field("Hospital / chamber", <input value={form.workplace} onChange={(e) => set("workplace", e.target.value)} maxLength={200} className={input} />)}
      <div className="grid grid-cols-2 gap-3">
        {field("Experience (years)", <input type="number" min={0} max={70} value={form.experience_years} onChange={(e) => set("experience_years", e.target.value)} className={input} />)}
        {field("BMDC reg. no.", <input value={form.bmdc_number} onChange={(e) => set("bmdc_number", e.target.value)} maxLength={50} className={input} />)}
      </div>
      {field("About", <textarea value={form.bio} onChange={(e) => set("bio", e.target.value)} maxLength={2000} rows={3} className={cn(input, "h-auto py-2")} />, true)}
      <div className="flex justify-end sm:col-span-2">
        <PrimaryButton type="submit" disabled={save.isPending} className="h-10 px-5 text-sm">{save.isPending ? "Saving…" : "Save professional profile"}</PrimaryButton>
      </div>
    </form>
  );
}
