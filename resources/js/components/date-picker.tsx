import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DayPicker } from "react-day-picker";
import { addYears, format, isValid, parseISO } from "date-fns";
import { CalendarDays, X } from "lucide-react";
import { cn } from "@/lib/utils";

const ISO = "yyyy-MM-dd";
const parse = (s?: string | null) => {
  const d = s ? parseISO(s) : undefined;
  return d && isValid(d) ? d : undefined;
};

type Props = {
  /** Controlled value ("yyyy-MM-dd" or ""). */
  value?: string;
  /** Uncontrolled initial value; the form's reset() restores it. */
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Submitted with the form under this name (works with FormData). */
  name?: string;
  min?: string;
  max?: string;
  required?: boolean;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
  /** Earliest year in the year dropdown when no `min` is given (date of birth needs ~1900). */
  fromYear?: number;
  /** Show the "Today" shortcut (hide it when today is never a valid answer, e.g. date of birth). */
  showToday?: boolean;
};

/**
 * Standard single-date picker: a field showing "12 May 1990" that opens a calendar with
 * month/year dropdowns, Today and Clear. Rendered in a portal so cards never clip it.
 */
export function DatePicker({ value, defaultValue = "", onChange, name, min, max, required, placeholder = "Select a date", className, fromYear, showToday = true, ...aria }: Props) {
  const controlled = value !== undefined;
  const [inner, setInner] = useState(defaultValue);
  const current = controlled ? value : inner;
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const hidden = useRef<HTMLInputElement>(null);
  const popover = useRef<HTMLDivElement>(null);

  const selected = parse(current);
  const minDate = parse(min);
  const maxDate = parse(max);
  const today = new Date();
  const todayAllowed = (!minDate || today >= minDate) && (!maxDate || format(today, ISO) <= max!);

  const commit = useCallback((next: string) => {
    if (!controlled) setInner(next);
    onChange?.(next);
  }, [controlled, onChange]);

  // Restore the default when the surrounding <form> is reset.
  useEffect(() => {
    const form = hidden.current?.form;
    if (!form || controlled) return;
    const onReset = () => setInner(defaultValue);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [controlled, defaultValue]);

  const place = useCallback(() => {
    const r = trigger.current?.getBoundingClientRect();
    if (!r) return;
    const width = popover.current?.offsetWidth ?? 320;
    const height = popover.current?.offsetHeight ?? 380;
    const below = r.bottom + 6 + height <= window.innerHeight;
    setPos({
      top: below ? r.bottom + 6 : Math.max(8, r.top - height - 6),
      left: Math.min(Math.max(8, r.left), window.innerWidth - width - 8),
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    const raf = requestAnimationFrame(place); // re-measure once the popover has its real size
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!popover.current?.contains(t) && !trigger.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  function pick(d?: Date) {
    commit(d ? format(d, ISO) : "");
    setOpen(false);
    trigger.current?.focus();
  }

  const startMonth = minDate ?? new Date(fromYear ?? today.getFullYear() - 100, 0);
  const endMonth = maxDate ?? addYears(today, 10);

  return (
    <div className={cn("relative", className)}>
      <div className={cn("flex h-11 items-center rounded-lg border bg-card text-sm transition", open ? "border-primary ring-2 ring-ring/30" : "border-border")}>
        <button
          ref={trigger}
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={aria["aria-label"]}
          className="flex h-full min-w-0 flex-1 items-center gap-2 px-3 text-left outline-none"
        >
          <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className={cn("truncate", !selected && "text-muted-foreground")}>{selected ? format(selected, "dd MMM yyyy") : placeholder}</span>
        </button>
        {selected && !required && (
          <button type="button" onClick={() => commit("")} className="mr-1.5 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Clear date">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {/* Carries the value into FormData and native "required" validation. */}
      <input
        ref={hidden}
        name={name}
        value={current}
        required={required}
        onChange={() => {}}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
        onInvalid={() => trigger.current?.focus()}
      />

      {open && createPortal(
        <div
          ref={popover}
          role="dialog"
          aria-label="Choose date"
          className="fixed z-[60] rounded-xl border border-border bg-card p-3 shadow-soft"
          style={pos ? { top: pos.top, left: pos.left } : { visibility: "hidden", top: 0, left: 0 }}
        >
          <DayPicker
            mode="single"
            selected={selected}
            onSelect={pick}
            defaultMonth={selected ?? maxDate ?? today}
            captionLayout="dropdown"
            startMonth={startMonth}
            endMonth={endMonth}
            disabled={[...(minDate ? [{ before: minDate }] : []), ...(maxDate ? [{ after: maxDate }] : [])]}
            weekStartsOn={0}
            showOutsideDays
            className="ehr-calendar"
          />
          <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
            <button type="button" onClick={() => pick(undefined)} className="rounded-md px-2 py-1 text-sm font-medium text-muted-foreground hover:bg-muted">Clear</button>
            {showToday && <button type="button" disabled={!todayAllowed} onClick={() => pick(today)} className="rounded-md px-2 py-1 text-sm font-semibold text-primary hover:bg-primary-soft disabled:opacity-40">Today</button>}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
