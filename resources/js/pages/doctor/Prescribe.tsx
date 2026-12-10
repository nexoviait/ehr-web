import { useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Card, PageHeader } from "@/components/app-ui";
import { cleanLines, emptyLine, isComplete, MedicineLines } from "@/components/medicine-lines";
import { PatientPicker } from "@/components/patient-picker";
import { PrescriptionSheet } from "@/components/prescription-sheet";
import { usePrescribe } from "@/hooks/queries";
import { cn } from "@/lib/utils";
import type { Prescription } from "@/types/api";

const fieldCls = "h-11 w-full rounded-xl border border-border bg-card px-3.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30";
const areaCls = "w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30";

/** One visit, one prescription: the patient, the diagnosis, every medicine, and advice. */
export default function DoctorPrescribe() {
  const prescribe = usePrescribe();
  // ?patient=<id> (from the dashboard or a patient's chart) starts with that patient chosen.
  const [params, setParams] = useSearchParams();
  const [patientId, setPatientId] = useState(params.get("patient") ?? "");
  const [diagnosis, setDiagnosis] = useState("");
  const [advice, setAdvice] = useState("");
  const [lines, setLines] = useState([emptyLine()]);
  const [issued, setIssued] = useState<Prescription | null>(null);
  const [tried, setTried] = useState(false);

  const items = cleanLines(lines);
  const incomplete = items.some((l) => !isComplete(l));
  const canSubmit = !!patientId && items.length > 0 && !incomplete && !prescribe.isPending;

  function choose(id: string) {
    setPatientId(id);
    setParams(id ? { patient: id } : {}, { replace: true });
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTried(true);
    if (!canSubmit) return;
    prescribe.mutate(
      { patient_id: patientId, diagnosis: diagnosis.trim(), advice: advice.trim(), items },
      {
        onSuccess: (rx) => {
          setIssued(rx);
          setDiagnosis("");
          setAdvice("");
          setLines([emptyLine()]);
          setTried(false);
        },
      },
    );
  }

  const missing = [!patientId && "choose a patient", items.length === 0 && "add at least one medicine", incomplete && "finish every medicine (name, dose and duration)"].filter(Boolean);

  return (
    <>
      <PageHeader title="New e-Prescription" subtitle="Every medicine for this visit on one prescription. The patient collects them all with one pharmacy code." />

      <form onSubmit={submit} noValidate className="mx-auto max-w-3xl space-y-4">
        <Step n={1} title="Patient" hint="Only patients in your care are listed.">
          <PatientPicker value={patientId} onChange={choose} invalid={tried && !patientId} />
          {tried && !patientId && <p className="mt-2 text-xs text-rose-700">Choose who this prescription is for.</p>}
        </Step>

        <Step n={2} title="Diagnosis" hint="Optional. Printed on the prescription.">
          <input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} maxLength={500} placeholder="e.g. Acute bronchitis" aria-label="Diagnosis" className={fieldCls} />
        </Step>

        <Step n={3} title="Medicines" hint={`${items.length} added. Search the Bangladesh drug list by brand or generic name.`}>
          <MedicineLines lines={lines} onChange={setLines} />
          {(incomplete || (tried && items.length === 0)) && (
            <p className="mt-2 text-xs text-rose-700">{items.length === 0 ? "Add at least one medicine." : "Every medicine needs a name, a dose and a duration."}</p>
          )}
        </Step>

        <Step n={4} title="Advice" hint="Optional. Diet, rest, tests to do, when to come back.">
          <textarea value={advice} onChange={(e) => setAdvice(e.target.value)} rows={3} maxLength={5000} placeholder="e.g. Drink plenty of fluids. Come back if the fever lasts more than 3 days." aria-label="Advice" className={areaCls} />
        </Step>

        {/* Stays in reach at the bottom of the screen while the form scrolls. */}
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 rounded-2xl border border-border bg-card/95 p-3 shadow-soft backdrop-blur lg:bottom-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <p className={cn("flex-1 text-xs", tried && missing.length ? "text-rose-700" : "text-muted-foreground")}>
              {missing.length ? `To issue: ${missing.join(", ")}.` : `Ready: ${items.length} ${items.length === 1 ? "medicine" : "medicines"}, valid for 3 months.`}
            </p>
            <button type="submit" disabled={prescribe.isPending} className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-primary hover:bg-primary-deep disabled:opacity-60">
              {prescribe.isPending ? "Issuing…" : `Issue prescription${items.length > 1 ? ` (${items.length})` : ""}`}
            </button>
          </div>
        </div>
      </form>

      <PrescriptionSheet
        prescription={issued}
        onClose={() => setIssued(null)}
        footer={<button type="button" onClick={() => setIssued(null)} className="h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep">Done</button>}
      />
    </>
  );
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex items-start gap-3">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary">{n}</span>
        <div className="min-w-0">
          <h2 className="font-semibold leading-6">{n === 3 ? <><span className="mr-1 font-serif text-lg font-bold text-primary">℞</span>{title}</> : title}</h2>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      </div>
      {children}
    </Card>
  );
}
