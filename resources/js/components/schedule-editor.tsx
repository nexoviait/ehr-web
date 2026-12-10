import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarOff, Copy, Info, Plus, Trash2 } from "lucide-react";
import { PrimaryButton, Spinner } from "@/components/app-ui";
import { DatePicker } from "@/components/date-picker";
import { useAddTimeOff, useDoctorSchedule, useDoctorTimeOff, useRemoveTimeOff, useSaveDoctorSchedule } from "@/hooks/queries";
import { fmtSlot } from "@/lib/clinic-time";
import { fmtDay, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ScheduleDay } from "@/types/api";

/** Bangladesh working week order: Saturday first. */
const WEEK: { weekday: number; label: string; short: string }[] = [
  { weekday: 6, label: "Saturday", short: "Sat" },
  { weekday: 0, label: "Sunday", short: "Sun" },
  { weekday: 1, label: "Monday", short: "Mon" },
  { weekday: 2, label: "Tuesday", short: "Tue" },
  { weekday: 3, label: "Wednesday", short: "Wed" },
  { weekday: 4, label: "Thursday", short: "Thu" },
  { weekday: 5, label: "Friday", short: "Fri" },
];
const SLOT_LENGTHS = [10, 15, 20, 30, 45, 60];

/** Five-minute times from 06:00 to 23:55 (fits 10/15/20/30/45/60-minute grids). */
const TIMES = Array.from({ length: 216 }, (_, i) => {
  const m = 6 * 60 + i * 5;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

type Row = { on: boolean; start: string; end: string; hasBreak: boolean; break_start: string; break_end: string };
const DEFAULT_ROW: Row = { on: false, start: "09:00", end: "17:00", hasBreak: false, break_start: "13:00", break_end: "14:00" };

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Number of appointments a day yields (mirrors the server's grid). */
function slotCount(row: Row, slot: number) {
  if (!row.on) return 0;
  let n = 0;
  for (let m = toMin(row.start); m + slot <= toMin(row.end); m += slot) {
    if (row.hasBreak && m < toMin(row.break_end) && m + slot > toMin(row.break_start)) continue;
    n++;
  }
  return n;
}

function rowError(row: Row): string | null {
  if (!row.on) return null;
  if (toMin(row.end) <= toMin(row.start)) return "End must be after start";
  if (row.hasBreak && (toMin(row.break_start) < toMin(row.start) || toMin(row.break_end) > toMin(row.end) || toMin(row.break_end) <= toMin(row.break_start))) {
    return "Break must be inside working hours";
  }
  return null;
}

const selectCls = "h-9 rounded-lg border border-border bg-card px-2 text-sm tabular-nums outline-none focus:border-primary focus:ring-2 focus:ring-ring/30 disabled:opacity-40";

function TimeSelect({ value, onChange, disabled, label }: { value: string; onChange: (v: string) => void; disabled?: boolean; label: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} aria-label={label} className={selectCls}>
      {TIMES.map((t) => <option key={t} value={t}>{fmtSlot(t)}</option>)}
    </select>
  );
}

/** Weekly consultation hours + leave for one doctor. Used by admins and by the doctor. */
export function ScheduleEditor({ doctorId }: { doctorId: string }) {
  const schedule = useDoctorSchedule(doctorId);
  const save = useSaveDoctorSchedule(doctorId);

  const initial = useMemo(() => {
    const rows: Record<number, Row> = {};
    for (const { weekday } of WEEK) rows[weekday] = { ...DEFAULT_ROW };
    for (const d of schedule.data?.days ?? []) {
      rows[d.weekday] = {
        on: true, start: d.start, end: d.end,
        hasBreak: !!d.break_start, break_start: d.break_start ?? "13:00", break_end: d.break_end ?? "14:00",
      };
    }
    return { slot: schedule.data?.slot_minutes ?? 30, rows };
  }, [schedule.data]);

  const [slot, setSlot] = useState(initial.slot);
  const [rows, setRows] = useState(initial.rows);
  useEffect(() => { setSlot(initial.slot); setRows(initial.rows); }, [initial]);

  const dirty = slot !== initial.slot || JSON.stringify(rows) !== JSON.stringify(initial.rows);
  const errors = Object.fromEntries(WEEK.map(({ weekday }) => [weekday, rowError(rows[weekday])]));
  const hasErrors = Object.values(errors).some(Boolean);
  const weeklyTotal = WEEK.reduce((n, { weekday }) => n + slotCount(rows[weekday], slot), 0);

  const update = (weekday: number, patch: Partial<Row>) => setRows((r) => ({ ...r, [weekday]: { ...r[weekday], ...patch } }));

  function copyToAll(from: number) {
    const src = rows[from];
    setRows((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.on ? { ...src, on: true } : v])) as Record<number, Row>);
  }

  function submit() {
    const days: ScheduleDay[] = WEEK.filter(({ weekday }) => rows[weekday].on).map(({ weekday }) => {
      const r = rows[weekday];
      return { weekday, start: r.start, end: r.end, break_start: r.hasBreak ? r.break_start : null, break_end: r.hasBreak ? r.break_end : null };
    });
    save.mutate({ slot_minutes: slot, days });
  }

  if (schedule.isLoading) return <Spinner />;

  return (
    <div className="space-y-8">
      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-semibold">Weekly consultation hours</h3>
            <p className="text-sm text-muted-foreground">Patients can only book these times. Times are clinic time.</p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Appointment length</span>
            <select value={slot} onChange={(e) => setSlot(Number(e.target.value))} className={selectCls} aria-label="Appointment length">
              {SLOT_LENGTHS.map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </label>
        </div>

        {!schedule.data?.custom && (
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800 ring-1 ring-inset ring-sky-600/20">
            <Info className="mt-0.5 h-4 w-4 shrink-0" /> Using the clinic's default hours. Save to set this doctor's own schedule.
          </p>
        )}

        <div className="mt-4 rounded-xl border border-border">
          <ul className="divide-y divide-border text-sm">
              {WEEK.map(({ weekday, label }) => {
                const r = rows[weekday];
                const count = slotCount(r, slot);
                return (
                  <li key={weekday} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3", !r.on && "bg-muted/30")}>
                    <label className="flex w-36 cursor-pointer items-center gap-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={r.on}
                        aria-label={`${label} working`}
                        onClick={() => update(weekday, { on: !r.on })}
                        className={cn("relative h-5 w-9 shrink-0 rounded-full transition", r.on ? "bg-primary" : "bg-border")}
                      >
                        <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", r.on ? "left-[18px]" : "left-0.5")} />
                      </button>
                      <span className={cn("font-medium", !r.on && "text-muted-foreground")}>{label}</span>
                    </label>
                    {r.on ? (
                      <>
                        <div className="flex items-center gap-2">
                          <TimeSelect value={r.start} onChange={(v) => update(weekday, { start: v })} label={`${label} start`} />
                          <span className="text-muted-foreground">to</span>
                          <TimeSelect value={r.end} onChange={(v) => update(weekday, { end: v })} label={`${label} end`} />
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground">
                            <input type="checkbox" checked={r.hasBreak} onChange={(e) => update(weekday, { hasBreak: e.target.checked })} className="accent-[var(--primary)]" />
                            Break
                          </label>
                          {r.hasBreak && (
                            <>
                              <TimeSelect value={r.break_start} onChange={(v) => update(weekday, { break_start: v })} label={`${label} break start`} />
                              <span className="text-muted-foreground">–</span>
                              <TimeSelect value={r.break_end} onChange={(v) => update(weekday, { break_end: v })} label={`${label} break end`} />
                            </>
                          )}
                        </div>
                        <div className="ml-auto flex items-center gap-2">
                          {errors[weekday] ? (
                            <span className="text-xs font-medium text-rose-600">{errors[weekday]}</span>
                          ) : (
                            <>
                              <span className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">{count} appointment{count === 1 ? "" : "s"}</span>
                              <button type="button" onClick={() => copyToAll(weekday)} title="Copy these hours to all working days" aria-label={`Copy ${label} hours to all working days`} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    ) : (
                      <span className="text-sm text-muted-foreground">Not available</span>
                    )}
                  </li>
                );
              })}
          </ul>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground"><span className="font-semibold text-foreground tabular-nums">{weeklyTotal}</span> appointment slots per week</p>
          <div className="flex gap-2">
            {dirty && <button type="button" onClick={() => { setSlot(initial.slot); setRows(initial.rows); }} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Discard</button>}
            <PrimaryButton type="button" onClick={submit} disabled={(!dirty && schedule.data?.custom) || hasErrors || save.isPending} className="h-10 px-5 text-sm">
              {save.isPending ? "Saving…" : "Save schedule"}
            </PrimaryButton>
          </div>
        </div>
      </section>

      <TimeOffSection doctorId={doctorId} />
    </div>
  );
}

function TimeOffSection({ doctorId }: { doctorId: string }) {
  const list = useDoctorTimeOff(doctorId);
  const add = useAddTimeOff(doctorId);
  const remove = useRemoveTimeOff(doctorId);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!from) return;
    add.mutate({ starts_on: from, ends_on: to || from, reason: reason.trim() || null }, { onSuccess: () => { setFrom(""); setTo(""); setReason(""); } });
  }

  return (
    <section>
      <h3 className="font-semibold">Leave &amp; holidays</h3>
      <p className="text-sm text-muted-foreground">No appointments can be booked on these days.</p>

      <form onSubmit={submit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_1.5fr_auto] sm:items-end">
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">From</span>
          <DatePicker value={from} onChange={(v) => { setFrom(v); if (to && v > to) setTo(v); }} min={todayISO()} placeholder="Start date" aria-label="Leave start" />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">To</span>
          <DatePicker value={to} onChange={setTo} min={from || todayISO()} placeholder="Same day" aria-label="Leave end" />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Reason (optional)</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="e.g. Conference, Eid holiday" className="h-11 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30" />
        </label>
        <PrimaryButton type="submit" disabled={!from || add.isPending} className="h-11 px-4 text-sm"><Plus className="h-4 w-4" /> Add</PrimaryButton>
      </form>

      <div className="mt-4 rounded-xl border border-border">
        {list.isLoading ? <Spinner /> : (list.data ?? []).length === 0 ? (
          <p className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-muted-foreground"><CalendarOff className="h-4 w-4" /> No upcoming leave.</p>
        ) : (
          <ul className="divide-y divide-border">
            {(list.data ?? []).map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <p className="font-medium">{t.starts_on === t.ends_on ? fmtDay(t.starts_on) : `${fmtDay(t.starts_on)} – ${fmtDay(t.ends_on)}`}</p>
                  {t.reason && <p className="text-xs text-muted-foreground">{t.reason}</p>}
                </div>
                <button type="button" onClick={() => remove.mutate(t.id)} disabled={remove.isPending} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-rose-600" aria-label="Remove leave">
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
