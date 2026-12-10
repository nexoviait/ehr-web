import { useDeferredValue, useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, HeartPulse, Loader2, Phone, Pill, Search, X } from "lucide-react";
import { UserAvatar } from "@/components/user-avatar";
import { usePatient, usePatients } from "@/hooks/queries";
import { demographics } from "@/lib/patient";
import { cn } from "@/lib/utils";
import type { Patient } from "@/types/api";

const PAGE = 20;

/**
 * Search-as-you-type patient chooser (an ARIA combobox). Once chosen, it shows who the patient is
 * and their clinical alerts (allergies, conditions, current medicines) so they are in view while
 * prescribing. Doctors see their own patients; administrators see everyone (the API scopes the search).
 */
export function PatientPicker({ value, onChange, invalid, compact }: {
  value: string;
  onChange: (id: string) => void;
  invalid?: boolean;
  /** Name and details only, without the medical alerts (when the page shows them itself). */
  compact?: boolean;
}) {
  const chosen = usePatient(value || null);

  if (value) {
    return chosen.isLoading ? (
      <div className="flex h-[72px] items-center gap-2 rounded-xl border border-border px-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading patient…</div>
    ) : chosen.data ? (
      <ChosenPatient patient={chosen.data} onChange={() => onChange("")} compact={compact} />
    ) : (
      <Finder onPick={onChange} invalid={invalid} />
    );
  }
  return <Finder onPick={onChange} invalid={invalid} />;
}

function Finder({ onPick, invalid }: { onPick: (id: string) => void; invalid?: boolean }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const search = useDeferredValue(q.trim());
  const query = usePatients({ search, per_page: PAGE });
  const list = query.data?.data ?? [];
  const total = query.data?.meta.total ?? 0;
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => setActive(0), [search]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, list.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && open && list[active]) { e.preventDefault(); onPick(list[active].id); }
    else if (e.key === "Escape") setOpen(false);
  }

  return (
    <div ref={box} className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && list[active] ? `${listId}-${list[active].id}` : undefined}
        aria-invalid={invalid || undefined}
        aria-label="Search patients"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
        placeholder="Search patients by name…"
        autoComplete="off"
        className={cn(
          "h-12 w-full rounded-xl border bg-card pl-10 pr-10 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30",
          invalid ? "border-rose-400" : "border-border",
        )}
      />
      {query.isFetching && <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />}

      {open && (
        <div id={listId} role="listbox" aria-label="Patients" className="absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-xl border border-border bg-card shadow-soft">
          {query.isLoading ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">Loading…</p>
          ) : list.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              {search ? <>No patient called “{search}” in your care.</> : "You have no patients yet. Confirm an appointment or ask administration to assign one."}
            </p>
          ) : (
            <>
              {list.map((p, i) => (
                <button
                  type="button"
                  key={p.id}
                  id={`${listId}-${p.id}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => onPick(p.id)}
                  className={cn("flex w-full items-center gap-3 px-4 py-2.5 text-left", i === active && "bg-muted")}
                >
                  <UserAvatar name={p.name || "?"} seed={p.id} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.name || "Unnamed patient"}</span>
                    <span className="block truncate text-xs text-muted-foreground">{[demographics(p.profile), p.profile?.phone].filter(Boolean).join(" · ") || "No details yet"}</span>
                  </span>
                  {p.profile?.allergies && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
                      <AlertTriangle className="h-3 w-3" aria-hidden /> Allergy
                    </span>
                  )}
                </button>
              ))}
              {total > list.length && <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">Showing {list.length} of {total}. Keep typing to narrow it down.</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ChosenPatient({ patient: p, onChange, compact }: { patient: Patient; onChange: () => void; compact?: boolean }) {
  const pr = p.profile;
  const alerts = [
    { icon: AlertTriangle, label: "Allergies", value: pr?.allergies, cls: "bg-rose-50 text-rose-900 ring-rose-600/20", iconCls: "text-rose-600" },
    { icon: HeartPulse, label: "Conditions", value: pr?.chronic_conditions, cls: "bg-amber-50 text-amber-900 ring-amber-600/20", iconCls: "text-amber-600" },
    { icon: Pill, label: "Already taking", value: pr?.current_medications, cls: "bg-muted text-foreground ring-border", iconCls: "text-muted-foreground" },
  ].filter((a) => a.value);

  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <div className="flex items-center gap-3 p-3">
        <UserAvatar name={p.name || "?"} seed={p.id} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{p.name || "Unnamed patient"}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span>{demographics(pr) || "Age and sex not recorded"}</span>
            {pr?.phone && <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" aria-hidden />{pr.phone}</span>}
          </p>
        </div>
        <button type="button" onClick={onChange} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted" aria-label="Choose a different patient">
          <X className="h-4 w-4" /> Change
        </button>
      </div>
      {!compact && <div className="space-y-1.5 border-t border-border bg-muted/30 p-3">
        {alerts.length ? alerts.map(({ icon: Icon, label, value, cls, iconCls }) => (
          <p key={label} className={cn("flex items-start gap-2 rounded-lg px-3 py-2 text-sm ring-1 ring-inset", cls)}>
            <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", iconCls)} aria-hidden />
            <span><span className="font-semibold">{label}:</span> {value}</span>
          </p>
        )) : (
          <p className="text-xs text-muted-foreground">No allergies, conditions or current medicines recorded. Ask the patient before prescribing.</p>
        )}
      </div>}
    </div>
  );
}
