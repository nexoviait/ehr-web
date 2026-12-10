import { useState } from "react";
import { ArrowDown, ArrowUp, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiError } from "@/lib/api";
import { downloadReportPdf } from "@/lib/download";
import { cn } from "@/lib/utils";
import type { ResultFlag, TestReport, TestResult } from "@/types/api";

/** Low and high carry an arrow and a word, never colour alone. */
export function FlagBadge({ flag }: { flag: ResultFlag | null }) {
  if (flag === "high" || flag === "low") {
    const Icon = flag === "high" ? ArrowUp : ArrowDown;
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold uppercase text-rose-700 ring-1 ring-inset ring-rose-600/20">
        <Icon className="h-3 w-3" aria-hidden /> {flag}
      </span>
    );
  }
  if (flag === "normal") return <span className="text-xs font-medium text-emerald-700">Normal</span>;
  return null;
}

/** The measured values of a lab report, with out-of-range values highlighted. */
export function ResultsTable({ results, compact = false }: { results: TestResult[]; compact?: boolean }) {
  if (!results.length) return null;
  const abnormal = results.filter((r) => r.flag === "low" || r.flag === "high").length;
  const cell = compact ? "px-2.5 py-2" : "px-3 py-2.5";

  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className={cell}>Parameter</th>
              <th className={cell}>Result</th>
              <th className={cn(cell, "hidden sm:table-cell")}>Reference</th>
              <th className={cell}><span className="sr-only">Flag</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {results.map((r) => {
              const out = r.flag === "low" || r.flag === "high";
              return (
                <tr key={r.id} className={cn(out && "bg-rose-50/40")}>
                  <td className={cell}>
                    {r.parameter}
                    {/* The reference column is hidden on phones; keep the range under the name. */}
                    {r.reference_range && <span className="block text-[11px] text-muted-foreground sm:hidden">Ref {r.reference_range}</span>}
                  </td>
                  <td className={cn(cell, "whitespace-nowrap tabular-nums", out ? "font-bold text-rose-700" : "font-medium")}>
                    {r.value}{r.unit && <span className="ml-1 text-xs font-normal text-muted-foreground">{r.unit}</span>}
                  </td>
                  <td className={cn(cell, "hidden whitespace-nowrap text-muted-foreground sm:table-cell")}>{r.reference_range ?? ""}</td>
                  <td className={cn(cell, "text-right")}><FlagBadge flag={r.flag} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {abnormal ? `${abnormal} of ${results.length} outside the reference range.` : `${results.length} results, none outside the reference range.`}
      </p>
    </div>
  );
}

/** Generates and saves the printable lab report. */
export function DownloadPdfButton({ report, variant = "solid", className }: { report: Pick<TestReport, "id" | "report_no">; variant?: "solid" | "outline" | "icon"; className?: string }) {
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      await downloadReportPdf(report.id, `${report.report_no}.pdf`);
    } catch (err) {
      toast.error(apiError(err, "Could not create the PDF. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  const Icon = busy ? Loader2 : Download;
  if (variant === "icon") {
    return (
      <button type="button" onClick={() => void run()} disabled={busy} title="Download PDF" aria-label={`Download PDF of report ${report.report_no}`} className={cn("grid h-8 w-8 place-items-center rounded-lg border border-border text-muted-foreground hover:border-primary/40 hover:text-primary disabled:opacity-60", className)}>
        <Icon className={cn("h-4 w-4", busy && "animate-spin")} />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => void run()}
      disabled={busy}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-60",
        variant === "solid" ? "bg-primary text-primary-foreground hover:bg-primary-deep" : "border border-border hover:border-primary/40 hover:text-primary",
        className,
      )}
    >
      <Icon className={cn("h-4 w-4", busy && "animate-spin")} /> {busy ? "Preparing PDF…" : "Download PDF"}
    </button>
  );
}
