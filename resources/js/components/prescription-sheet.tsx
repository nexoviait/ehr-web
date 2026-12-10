import { useState, type ReactNode } from "react";
import { QrCode, RotateCw, Stethoscope } from "lucide-react";
import { Dialog } from "@/components/dialog";
import { PrescriptionPass } from "@/components/prescription-pass";
import { isRenewable, RenewalState, RequestRenewalDialog } from "@/components/renewal-request";
import { ValidityBadge } from "@/components/validity-badge";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Prescription } from "@/types/api";

/** "Paracetamol 500mg, Cetirizine 10mg +1 more": a one-line name for a prescription. */
export function medicineSummary(p: Prescription, show = 2) {
  const names = p.items.map((i) => i.medication);
  const rest = names.length - show;
  return names.slice(0, show).join(", ") + (rest > 0 ? ` +${rest} more` : "");
}

export const medicineCount = (p: Prescription) => `${p.items.length} ${p.items.length === 1 ? "medicine" : "medicines"}`;

/** The full prescription as written: doctor, diagnosis, every medicine, advice. */
export function PrescriptionBody({ prescription: p, patientName }: { prescription: Prescription; patientName?: string }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-muted/60 p-4 text-sm sm:gap-x-6">
        <Meta label="Doctor" className="col-span-2 sm:col-span-1"><span className="inline-flex items-center gap-1.5 font-medium"><Stethoscope className="h-4 w-4 text-muted-foreground" />{p.doctor?.name}</span></Meta>
        <Meta label="Issued">{fmtDate(p.created_at)}</Meta>
        <Meta label="Patient">{patientName ?? p.patient?.name}</Meta>
        <Meta label="Valid until" className="col-span-2 sm:col-span-1"><ValidityBadge expiresAt={p.expires_at} isExpired={p.is_expired} /></Meta>
        {p.code && <Meta label="Pharmacy code"><span className="font-mono font-semibold tracking-wider">{p.code}</span></Meta>}
        <Meta label="Status">
          {p.status === "dispensed" ? `Dispensed${p.dispensed_at ? ` ${fmtDate(p.dispensed_at)}` : ""}${p.dispensed_by ? ` by ${p.dispensed_by.name}` : ""}` : p.is_expired ? "Not collected" : "Ready to collect"}
        </Meta>
      </div>

      {p.diagnosis && (
        <section>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Diagnosis</h3>
          <p className="font-medium">{p.diagnosis}</p>
        </section>
      )}

      <section>
        <h3 className="mb-2 flex items-baseline gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <span className="font-serif text-xl font-bold normal-case tracking-normal text-primary">℞</span> Medicines ({p.items.length})
        </h3>
        {/* Phones: one block per medicine, so dose and duration are never cut off. */}
        <ol className="divide-y divide-border overflow-hidden rounded-xl border border-border sm:hidden">
          {p.items.map((item, i) => (
            <li key={item.id} className="flex gap-3 p-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{item.medication}</p>
                <dl className="mt-1.5 grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-lg bg-muted/60 px-2.5 py-1.5"><dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Dose</dt><dd className="font-medium tabular-nums">{item.dosage}</dd></div>
                  <div className="rounded-lg bg-muted/60 px-2.5 py-1.5"><dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Duration</dt><dd className="font-medium">{item.duration}</dd></div>
                </dl>
                {item.instructions && <p className="mt-1.5 text-xs text-muted-foreground">{item.instructions}</p>}
              </div>
            </li>
          ))}
        </ol>
        <div className="hidden overflow-hidden rounded-xl border border-border sm:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <tr><th className="w-10 px-3 py-2.5">#</th><th className="px-3 py-2.5">Medicine</th><th className="px-3 py-2.5">Dose</th><th className="px-3 py-2.5">Duration</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {p.items.map((item, i) => (
                <tr key={item.id} className="align-top">
                  <td className="px-3 py-3 tabular-nums text-muted-foreground">{i + 1}</td>
                  <td className="px-3 py-3">
                    <p className="font-semibold">{item.medication}</p>
                    {item.instructions && <p className="mt-0.5 text-xs text-muted-foreground">{item.instructions}</p>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-medium tabular-nums">{item.dosage}</td>
                  <td className="whitespace-nowrap px-3 py-3">{item.duration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {p.advice && (
        <section>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Advice</h3>
          <p className="whitespace-pre-line text-sm">{p.advice}</p>
        </section>
      )}
    </div>
  );
}

function Meta({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0 break-words", className)}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}

/** A read-only prescription in a dialog, for doctors and pharmacists. */
export function PrescriptionSheet({ prescription, onClose, footer }: { prescription: Prescription | null; onClose: () => void; footer?: ReactNode }) {
  return (
    <Dialog open={!!prescription} onClose={onClose} title="Prescription" description={prescription ? medicineCount(prescription) : undefined} className="max-w-2xl" footer={footer}>
      {prescription && <PrescriptionBody prescription={prescription} />}
    </Dialog>
  );
}

/**
 * The patient's view of one prescription, with what they can do next: show the code at the
 * pharmacy while it is valid, or ask the doctor to renew it once it is used up or expired.
 */
export function PatientPrescription({ prescription: p, patientName, onClose }: { prescription: Prescription | null; patientName: string; onClose: () => void }) {
  const [mode, setMode] = useState<"sheet" | "pass" | "renew">("sheet");
  const close = () => { setMode("sheet"); onClose(); };

  if (p && mode === "pass") return <PrescriptionPass prescription={p} patientName={patientName} onClose={close} />;
  if (p && mode === "renew") return <RequestRenewalDialog prescription={p} onClose={close} />;

  const canShow = !!p && p.status === "issued" && !p.is_expired && !!p.code;
  const canRenew = !!p && isRenewable(p) && p.renewal?.status !== "pending" && p.renewal?.status !== "approved";

  return (
    <Dialog
      open={!!p}
      onClose={close}
      title="Prescription"
      description={p ? `${medicineCount(p)} · ${p.doctor?.name ?? ""}` : undefined}
      className="max-w-2xl"
      footer={p && (canShow || canRenew) ? (
        <>
          <button type="button" onClick={close} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Close</button>
          {canShow && (
            <button type="button" onClick={() => setMode("pass")} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep">
              <QrCode className="h-4 w-4" /> Show at pharmacy
            </button>
          )}
          {canRenew && (
            <button type="button" onClick={() => setMode("renew")} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep">
              <RotateCw className="h-4 w-4" /> {p.renewal?.status === "declined" ? "Request again" : "Request renewal"}
            </button>
          )}
        </>
      ) : undefined}
    >
      {p && (
        <>
          {p.renewal && <div className="-mt-1 mb-4"><RenewalState prescription={p} /></div>}
          <PrescriptionBody prescription={p} patientName={patientName} />
        </>
      )}
    </Dialog>
  );
}
