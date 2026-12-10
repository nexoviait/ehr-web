import { Plus, Trash2 } from "lucide-react";
import { MedicationInput } from "@/components/drug-search";
import type { PrescriptionItem, PrescriptionItemInput } from "@/types/api";

export const MAX_MEDICINES = 20;

const fieldCls = "h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30";

/** Common Bangladeshi dose shorthand (morning + noon + night) and durations, offered as suggestions. */
const DOSES = ["1+0+1", "1+1+1", "0+0+1", "1+0+0", "0+1+0", "1+1+1+1", "½+0+½", "2 puffs when needed"];
const DURATIONS = ["3 days", "5 days", "7 days", "10 days", "14 days", "1 month", "3 months", "Continue"];

export const emptyLine = (): PrescriptionItemInput => ({ medication: "", dosage: "", duration: "", instructions: "" });

export const fromItems = (items: PrescriptionItem[]): PrescriptionItemInput[] =>
  items.map(({ medication, dosage, duration, instructions }) => ({ medication, dosage, duration, instructions: instructions ?? "" }));

export const isComplete = (l: PrescriptionItemInput) => !!(l.medication.trim() && l.dosage.trim() && l.duration.trim());

/** Trimmed lines ready to send; blank trailing rows the doctor didn't fill are dropped. */
export const cleanLines = (lines: PrescriptionItemInput[]) =>
  lines
    .map((l) => ({ medication: l.medication.trim(), dosage: l.dosage.trim(), duration: l.duration.trim(), instructions: l.instructions.trim() }))
    .filter((l) => l.medication || l.dosage || l.duration || l.instructions);

/** Editable list of medicine lines: one row per medicine, add and remove as needed. */
export function MedicineLines({ lines, onChange }: { lines: PrescriptionItemInput[]; onChange: (lines: PrescriptionItemInput[]) => void }) {
  const update = (i: number, key: keyof PrescriptionItemInput, value: string) => onChange(lines.map((l, j) => (j === i ? { ...l, [key]: value } : l)));

  return (
    <div className="space-y-3">
      <datalist id="rx-doses">{DOSES.map((d) => <option key={d} value={d} />)}</datalist>
      <datalist id="rx-durations">{DURATIONS.map((d) => <option key={d} value={d} />)}</datalist>

      {lines.map((line, i) => (
        <fieldset key={i} className="rounded-xl border border-border bg-muted/30 p-3">
          <legend className="sr-only">Medicine {i + 1}</legend>
          <div className="flex items-start gap-2">
            <span className="mt-2.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary-soft text-[11px] font-bold text-primary">{i + 1}</span>
            <div className="grid grid-cols-1 flex-1 gap-2 sm:grid-cols-[1fr_10rem_8rem]">
              <MedicationInput value={line.medication} onChange={(v) => update(i, "medication", v)} maxLength={500} placeholder="Brand or generic, e.g. Napa 500 mg" aria-label={`Medicine ${i + 1}`} className={fieldCls} />
              <input value={line.dosage} onChange={(e) => update(i, "dosage", e.target.value)} maxLength={500} list="rx-doses" placeholder="Dose (1+0+1)" aria-label={`Dose for medicine ${i + 1}`} className={fieldCls} />
              <input value={line.duration} onChange={(e) => update(i, "duration", e.target.value)} maxLength={500} list="rx-durations" placeholder="Duration" aria-label={`Duration for medicine ${i + 1}`} className={fieldCls} />
              <input value={line.instructions} onChange={(e) => update(i, "instructions", e.target.value)} maxLength={1000} placeholder="Instructions (optional), e.g. after meals" aria-label={`Instructions for medicine ${i + 1}`} className={`${fieldCls} sm:col-span-3`} />
            </div>
            <button
              type="button"
              onClick={() => onChange(lines.filter((_, j) => j !== i))}
              disabled={lines.length === 1}
              aria-label={`Remove medicine ${i + 1}`}
              title="Remove"
              className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-rose-50 hover:text-rose-700 disabled:invisible"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </fieldset>
      ))}

      <button
        type="button"
        onClick={() => onChange([...lines, emptyLine()])}
        disabled={lines.length >= MAX_MEDICINES}
        className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-primary/50 text-sm font-semibold text-primary hover:bg-primary-soft disabled:opacity-50"
      >
        <Plus className="h-4 w-4" /> Add medicine
      </button>
    </div>
  );
}
