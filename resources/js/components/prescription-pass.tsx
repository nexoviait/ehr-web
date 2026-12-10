import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { Printer, X } from "lucide-react";
import { PrimaryButton } from "@/components/app-ui";
import { ValidityBadge } from "@/components/validity-badge";
import { fmtDate } from "@/lib/format";
import type { Prescription } from "@/types/api";

/**
 * What the patient shows at the pharmacy: the code in large type and as a QR.
 * The QR holds only the code, never any patient data. Printing shows just this pass.
 */
export function PrescriptionPass({ prescription, patientName, onClose }: { prescription: Prescription; patientName: string; onClose: () => void }) {
  const [qr, setQr] = useState("");
  const code = prescription.code ?? "";

  useEffect(() => {
    let cancelled = false;
    QRCode.toString(code, { type: "svg", margin: 1, width: 220, errorCorrectionLevel: "M" }).then((svg) => {
      if (!cancelled) setQr(svg);
    });
    return () => { cancelled = true; };
  }, [code]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div id="print-area" className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 print:static print:bg-transparent" role="dialog" aria-modal="true" aria-label="Prescription pass">
      <div className="relative w-full max-w-sm rounded-3xl bg-card p-6 text-center shadow-soft print:shadow-none">
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full p-1 text-muted-foreground hover:bg-muted print:hidden" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">EHR-BD · e-Prescription</p>
        <p className="mt-1 text-sm text-muted-foreground">ফার্মেসিতে এই কোডটি দেখান · Show this code at the pharmacy</p>
        <div className="mx-auto mt-4 h-[220px] w-[220px]" dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="mt-3 font-mono text-3xl font-bold tracking-[0.15em] text-primary">{code}</p>
        <div className="mt-3 flex justify-center"><ValidityBadge expiresAt={prescription.expires_at} isExpired={prescription.is_expired} /></div>
        <div className="mt-5 space-y-1 rounded-xl bg-muted p-4 text-left text-sm">
          <p><span className="text-muted-foreground">Patient:</span> <span className="font-semibold">{patientName}</span></p>
          <p><span className="text-muted-foreground">Doctor:</span> {prescription.doctor?.name} · {fmtDate(prescription.created_at)}</p>
          <ol className="mt-2 space-y-1 border-t border-border pt-2">
            {prescription.items.map((item, i) => (
              <li key={item.id} className="flex gap-2">
                <span className="tabular-nums text-muted-foreground">{i + 1}.</span>
                <span><span className="font-semibold">{item.medication}</span> <span className="text-muted-foreground">· {item.dosage} · {item.duration}</span></span>
              </li>
            ))}
          </ol>
        </div>
        <PrimaryButton className="mt-5 w-full print:hidden" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Print
        </PrimaryButton>
      </div>
    </div>,
    document.body,
  );
}
