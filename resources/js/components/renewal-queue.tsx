import { useState } from "react";
import { Check, Pill, RotateCw, X } from "lucide-react";
import { Card, Pager, SectionTitle, Spinner, textareaCls } from "@/components/app-ui";
import { Dialog } from "@/components/dialog";
import { cleanLines, fromItems, isComplete, MedicineLines } from "@/components/medicine-lines";
import { UserAvatar } from "@/components/user-avatar";
import { fmtClinicDay } from "@/components/validity-badge";
import { useApproveRenewal, useDeclineRenewal, useRenewals } from "@/hooks/queries";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useDoctorSide } from "@/lib/acting-patient";
import type { PrescriptionRenewal } from "@/types/api";

const fieldCls = "h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30";
const DECLINE_REASONS = [
  "Please book a follow-up visit first",
  "This medicine is no longer needed",
  "I'll prescribe a different medicine at your next visit",
];

/** The doctor's queue of patients asking to renew a prescription they wrote. */
export function RenewalQueue() {
  const side = useDoctorSide();
  const [page, setPage] = useState(1);
  const query = useRenewals({ status: "pending", as: side, page, per_page: 5 });
  const [approving, setApproving] = useState<PrescriptionRenewal | null>(null);
  const [declining, setDeclining] = useState<PrescriptionRenewal | null>(null);
  const items = query.data?.data ?? [];
  const total = query.data?.meta.total ?? 0;

  // Nothing waiting: keep the dashboard quiet rather than show an empty section.
  if (query.isSuccess && total === 0) return null;

  return (
    <section className="mt-8">
      <SectionTitle title={`Renewal Requests${total ? ` (${total})` : ""}`} />
      {query.isLoading ? <Spinner /> : (
        <Card className="overflow-hidden p-0">
          <ul className="divide-y divide-border">
            {items.map((r) => {
              const rx = r.prescription;
              return (
                <li key={r.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                  <UserAvatar name={r.patient.name} seed={r.patient.id} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{r.patient.name}</p>
                    {rx.diagnosis && <p className="text-xs text-muted-foreground">Diagnosis: <span className="font-medium text-foreground">{rx.diagnosis}</span></p>}
                    <ul className="mt-1 space-y-0.5">
                      {rx.items.map((item) => (
                        <li key={item.id} className="flex items-center gap-1.5 text-sm"><Pill className="h-3.5 w-3.5 shrink-0 text-primary" /><span className="font-medium">{item.medication}</span><span className="text-muted-foreground">· {item.dosage} · {item.duration}</span></li>
                      ))}
                    </ul>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Issued {fmtDate(rx.created_at)} · {rx.status === "dispensed" ? `dispensed ${fmtDate(rx.dispensed_at)}` : `expired ${fmtClinicDay(rx.expires_at)}`} · asked {fmtDate(r.created_at)}
                    </p>
                    {r.patient_note && <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm">“{r.patient_note}”</p>}
                  </div>
                  <div className="flex shrink-0 gap-2 sm:flex-col">
                    <button onClick={() => setApproving(r)} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary sm:w-28 sm:flex-none px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-deep">
                      <Check className="h-4 w-4" /> Renew
                    </button>
                    <button onClick={() => setDeclining(r)} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border sm:w-28 sm:flex-none border-border px-4 text-sm font-medium hover:bg-muted">
                      <X className="h-4 w-4" /> Decline
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {(query.data?.meta.last_page ?? 1) > 1 && <div className="border-t border-border px-4 py-3"><Pager meta={query.data?.meta} onPage={setPage} /></div>}
        </Card>
      )}

      {approving && <ApproveDialog renewal={approving} onClose={() => setApproving(null)} />}
      {declining && <DeclineDialog renewal={declining} onClose={() => setDeclining(null)} />}
    </section>
  );
}

function ApproveDialog({ renewal, onClose }: { renewal: PrescriptionRenewal; onClose: () => void }) {
  const rx = renewal.prescription;
  const approve = useApproveRenewal();
  const [lines, setLines] = useState(() => fromItems(rx.items));
  const [note, setNote] = useState("");
  const items = cleanLines(lines);
  const valid = items.length > 0 && items.every(isComplete);

  return (
    <Dialog
      open
      onClose={onClose}
      title="Renew prescription"
      description={`For ${renewal.patient.name}. Adjust the medicines if needed; a new prescription with a new pharmacy code is issued, valid for 3 months.`}
      className="max-w-2xl"
      footer={
        <>
          <button type="button" onClick={onClose} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Cancel</button>
          <button
            type="button"
            disabled={!valid || approve.isPending}
            onClick={() => approve.mutate({ id: renewal.id, items, note: note.trim() }, { onSuccess: onClose })}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-50"
          >
            <RotateCw className="h-4 w-4" /> {approve.isPending ? "Issuing…" : "Issue new prescription"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {renewal.patient_note && (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm"><span className="text-muted-foreground">Patient says: </span>“{renewal.patient_note}”</p>
        )}
        {rx.diagnosis && <p className="text-sm"><span className="text-muted-foreground">Diagnosis:</span> <span className="font-medium">{rx.diagnosis}</span></p>}
        <MedicineLines lines={lines} onChange={setLines} />
        {!valid && items.length > 0 && <p className="text-xs text-rose-700">Every medicine needs a name, a dose and a duration.</p>}
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Message to the patient <span className="font-normal text-muted-foreground">(optional)</span></span>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="e.g. Come in if it doesn't improve in two weeks." className={fieldCls} />
        </label>
      </div>
    </Dialog>
  );
}

function DeclineDialog({ renewal, onClose }: { renewal: PrescriptionRenewal; onClose: () => void }) {
  const decline = useDeclineRenewal();
  const [note, setNote] = useState("");
  const valid = note.trim() !== "";

  return (
    <Dialog
      open
      onClose={onClose}
      title="Decline renewal"
      description={`${renewal.patient.name} will see your reason on this prescription.`}
      footer={
        <>
          <button type="button" onClick={onClose} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Cancel</button>
          <button
            type="button"
            disabled={!valid || decline.isPending}
            onClick={() => decline.mutate({ id: renewal.id, note: note.trim() }, { onSuccess: onClose })}
            className="h-10 rounded-lg bg-destructive px-5 text-sm font-semibold text-destructive-foreground hover:opacity-90 disabled:opacity-50"
          >
            {decline.isPending ? "Declining…" : "Decline request"}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Reason</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={3} placeholder="Tell the patient why, and what to do next." className={textareaCls} autoFocus />
        </label>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Common reasons">
          <span className="w-full text-xs text-muted-foreground">Or pick a common reason:</span>
          {DECLINE_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setNote(r)}
              className={cn("rounded-full border px-3 py-1.5 text-xs font-medium transition", note === r ? "border-primary bg-primary-soft text-primary" : "border-border hover:border-primary/40")}
            >
              {r}
            </button>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
