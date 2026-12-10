import { useState } from "react";
import { CheckCircle2, Clock, Info, RotateCw, XCircle } from "lucide-react";
import { textareaCls } from "@/components/app-ui";
import { Dialog } from "@/components/dialog";
import { useRequestRenewal } from "@/hooks/queries";
import { fmtDate } from "@/lib/format";
import type { Prescription } from "@/types/api";

/** Expired, or already collected: nothing is left to pick up, so the patient may ask for more. */
export const isRenewable = (p: Prescription) => p.is_expired || p.status === "dispensed";

/** One line under the status badge telling the patient where their renewal request stands. */
export function RenewalState({ prescription: p }: { prescription: Prescription }) {
  const r = p.renewal;
  if (!r) return null;

  if (r.status === "pending") {
    return (
      <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-amber-700">
        <Clock className="h-3.5 w-3.5" /> Renewal requested {fmtDate(r.created_at)}
      </p>
    );
  }
  if (r.status === "approved") {
    return (
      <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5" /> Renewed. See the new prescription above
      </p>
    );
  }
  return (
    <div className="mt-1.5 max-w-56 text-xs">
      <p className="inline-flex items-center gap-1 font-medium text-rose-700"><XCircle className="h-3.5 w-3.5" /> Renewal declined</p>
      {r.doctor_note && <p className="mt-0.5 text-muted-foreground">“{r.doctor_note}”</p>}
    </div>
  );
}

/** The row action: ask, or show that the doctor already has it. */
export function RenewalAction({ prescription: p, onRequest }: { prescription: Prescription; onRequest: () => void }) {
  const r = p.renewal;
  if (r?.status === "pending") {
    return <span className="inline-flex h-8 items-center whitespace-nowrap rounded-lg bg-amber-50 px-3 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">Waiting for doctor</span>;
  }
  if (r?.status === "approved") return null;

  return (
    <button onClick={onRequest} className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-primary/40 px-3 text-xs font-semibold text-primary hover:bg-primary-soft">
      <RotateCw className="h-3.5 w-3.5" /> {r?.status === "declined" ? "Request again" : "Request renewal"}
    </button>
  );
}

export function RequestRenewalDialog({ prescription, onClose }: { prescription: Prescription | null; onClose: () => void }) {
  const request = useRequestRenewal();
  const [note, setNote] = useState("");

  function close() {
    setNote("");
    onClose();
  }

  function submit() {
    if (!prescription) return;
    request.mutate({ prescriptionId: prescription.id, note: note.trim() }, { onSuccess: close });
  }

  return (
    <Dialog
      open={!!prescription}
      onClose={close}
      title="Request a renewal"
      description={prescription ? `Your request goes to ${prescription.doctor?.name ?? "the doctor who prescribed it"}.` : undefined}
      footer={
        <>
          <button type="button" onClick={close} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Cancel</button>
          <button type="button" onClick={submit} disabled={request.isPending} className="h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-50">
            {request.isPending ? "Sending…" : "Send request"}
          </button>
        </>
      }
    >
      {prescription && (
        <div className="space-y-4">
          <div className="rounded-xl bg-muted p-4 text-sm">
            {prescription.diagnosis && <p className="mb-2 text-xs text-muted-foreground">Diagnosis: <span className="font-medium text-foreground">{prescription.diagnosis}</span></p>}
            <ol className="space-y-1">
              {prescription.items.map((item, i) => (
                <li key={item.id}><span className="tabular-nums text-muted-foreground">{i + 1}.</span> <span className="font-semibold">{item.medication}</span> <span className="text-muted-foreground">· {item.dosage} · {item.duration}</span></li>
              ))}
            </ol>
          </div>
          <label className="block">
            <span className="mb-2 block text-sm font-medium">Note for your doctor <span className="font-normal text-muted-foreground">(optional)</span></span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="For example: the symptoms came back last week, or I still need it every day."
              className={textareaCls}
              autoFocus
            />
            <span className="mt-1 block text-right text-xs text-muted-foreground">{note.length}/1000</span>
          </label>
          <p className="flex gap-2 rounded-lg bg-sky-50 p-3 text-xs text-sky-800 ring-1 ring-inset ring-sky-600/15">
            <Info className="mt-px h-4 w-4 shrink-0" />
            If the doctor approves, a new prescription with a new pharmacy code appears in your records, valid for 3 months. If not, you'll see the doctor's reason here.
          </p>
        </div>
      )}
    </Dialog>
  );
}
