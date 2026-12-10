import type { ReactNode } from "react";
import { Paperclip } from "lucide-react";
import { toast } from "sonner";
import { bodyPartLabel, useBodyPartMap } from "@/components/body-part-select";
import { Dialog } from "@/components/dialog";
import { DownloadPdfButton, ResultsTable } from "@/components/lab-results";
import { ValidityBadge } from "@/components/validity-badge";
import { apiError } from "@/lib/api";
import { openReportFile } from "@/lib/download";
import { fmtDate, fmtDay } from "@/lib/format";
import type { MedicalRecord, TestReport } from "@/types/api";

export type RecordDetail = { kind: "report"; item: TestReport } | { kind: "note"; item: MedicalRecord };

/** Side panel with everything about one test report or clinical note. Shared by the dashboard and Records. */
export function RecordDetailDialog({ detail, onClose }: { detail: RecordDetail | null; onClose: () => void }) {
  const parts = useBodyPartMap();

  async function openFile(t: TestReport) {
    try {
      await openReportFile(t.id, t.file_name);
    } catch (err) {
      toast.error(apiError(err, "Could not open the report file."));
    }
  }

  return (
    <Dialog
      open={!!detail}
      onClose={onClose}
      variant="right"
      title={detail ? (detail.kind === "report" ? detail.item.test_name : detail.item.title) : ""}
      description={detail ? (detail.kind === "report" ? `Test report · ${detail.item.report_no}` : detail.item.kind) : undefined}
      footer={detail?.kind === "report" ? <DownloadPdfButton report={detail.item} className="w-full" /> : undefined}
    >
      {detail?.kind === "report" && (
        <div className="space-y-1">
          <Row label="Status"><ValidityBadge expiresAt={detail.item.expires_at} isExpired={detail.item.is_expired} /></Row>
          <Row label="Test date">{fmtDay(detail.item.reported_on)}</Row>
          {detail.item.specimen && <Row label="Specimen">{detail.item.specimen}</Row>}
          <Row label="Reported by">{detail.item.uploaded_by?.name}</Row>
          {detail.item.referred_by && <Row label="Referred by">{detail.item.referred_by.name}</Row>}
          {detail.item.body_part && <Row label="Body part">{bodyPartLabel(parts.get(detail.item.body_part))}</Row>}
          {detail.item.results.length > 0 && <div className="pt-3"><ResultsTable results={detail.item.results} compact /></div>}
          {detail.item.result_text && <Block label="Findings">{detail.item.result_text}</Block>}
          {detail.item.notes && <Block label="Comments">{detail.item.notes}</Block>}
          {detail.item.has_file && (
            <button onClick={() => void openFile(detail.item)} className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted">
              <Paperclip className="h-4 w-4" /> Open {detail.item.file_name ?? "report file"}
            </button>
          )}
        </div>
      )}
      {detail?.kind === "note" && (
        <div className="space-y-1">
          <Row label="Doctor">{detail.item.author?.name}</Row>
          <Row label="Date">{fmtDate(detail.item.created_at)}</Row>
          {detail.item.body_part && <Row label="Body part">{bodyPartLabel(parts.get(detail.item.body_part))}</Row>}
          <Block label="Note">{detail.item.content}</Block>
        </div>
      )}
    </Dialog>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] items-center gap-3 border-b border-border py-2.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{children}</span>
    </div>
  );
}

function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="pt-3">
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="whitespace-pre-line rounded-xl bg-muted p-4 text-sm leading-relaxed">{children}</p>
    </div>
  );
}
