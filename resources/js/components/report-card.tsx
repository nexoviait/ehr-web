import { FlaskConical, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/app-ui";
import { DownloadPdfButton, ResultsTable } from "@/components/lab-results";
import { ValidityBadge } from "@/components/validity-badge";
import { apiError } from "@/lib/api";
import { openReportFile } from "@/lib/download";
import { fmtDay } from "@/lib/format";
import type { TestReport } from "@/types/api";

/** A test report with its validity, typed results and (if any) an authorised file link. */
export function ReportCard({ report: t, partLabel }: { report: TestReport; partLabel?: string }) {
  async function open() {
    try {
      await openReportFile(t.id, t.file_name);
    } catch (err) {
      toast.error(apiError(err, "Could not open the report file."));
    }
  }

  return (
    <Card className="flex items-start gap-4">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning"><FlaskConical className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{t.test_name}</p>
        <p className="text-sm text-muted-foreground">{fmtDay(t.reported_on)} · {t.uploaded_by?.name}</p>
        {partLabel && <p className="mt-1 text-xs font-medium text-primary">{partLabel}</p>}
        <p className="text-xs text-muted-foreground">{[t.report_no, t.specimen, t.referred_by ? `Referred by ${t.referred_by.name}` : null].filter(Boolean).join(" · ")}</p>
        {t.results.length > 0 && <div className="mt-3"><ResultsTable results={t.results} compact /></div>}
        {t.result_text && <p className="mt-2 whitespace-pre-line rounded-lg bg-muted p-3 text-sm">{t.result_text}</p>}
        {t.notes && <p className="mt-2 text-sm text-muted-foreground">{t.notes}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <ValidityBadge expiresAt={t.expires_at} isExpired={t.is_expired} />
          <DownloadPdfButton report={t} variant="outline" className="h-8 px-3 text-xs" />
          {t.has_file && (
            <button onClick={() => void open()} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
              <Paperclip className="h-4 w-4" /> Open {t.file_name ?? "report"}
            </button>
          )}
        </div>
      </div>
    </Card>
  );
}
