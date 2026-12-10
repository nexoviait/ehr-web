import { useDeferredValue, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, FlaskConical, Loader2, Plus, Search, Trash2, UserRound, X } from "lucide-react";
import { Card, PageHeader, Spinner, textareaCls } from "@/components/app-ui";
import { FormAlert } from "@/components/auth-layout";
import { BodyPartSelect } from "@/components/body-part-select";
import { DatePicker } from "@/components/date-picker";
import { DownloadPdfButton, FlagBadge } from "@/components/lab-results";
import { useDoctors, useLabPatients, useLabTemplates, useUploadTestReport } from "@/hooks/queries";
import { clinicToday } from "@/lib/clinic-time";
import { parseFormError, type FieldErrors } from "@/lib/form-errors";
import { flagOf } from "@/lib/reference-range";
import { cn } from "@/lib/utils";
import type { LabPatient, LabTemplate, TestReport, TestResultInput } from "@/types/api";

const fieldCls = "h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30 aria-[invalid=true]:border-destructive";
const MAX_FILE_MB = 10;
const blankRow = (): TestResultInput => ({ parameter: "", value: "", unit: "", reference_range: "" });

/** Rows the technician actually used; untouched blank rows from a template are dropped. */
const usedRows = (rows: TestResultInput[]) => rows.filter((r) => r.parameter.trim() || r.value.trim());

/**
 * The lab desk form: find the patient, pick a panel (or start blank), type the values, save.
 * Out-of-range values are flagged as you type; the PDF is generated from what's saved.
 */
export default function LabNewReport() {
  const today = clinicToday();
  const templates = useLabTemplates();
  const doctors = useDoctors();
  const [patient, setPatient] = useState<LabPatient | null>(null);
  const [template, setTemplate] = useState("");
  const [testName, setTestName] = useState("");
  const [specimen, setSpecimen] = useState("");
  const [reportedOn, setReportedOn] = useState(today);
  const [referredBy, setReferredBy] = useState("");
  const [rows, setRows] = useState<TestResultInput[]>([blankRow()]);
  const [findings, setFindings] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [saved, setSaved] = useState<TestReport | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const upload = useUploadTestReport(patient?.id ?? "");

  function applyTemplate(t: LabTemplate) {
    const hasValues = rows.some((r) => r.value.trim());
    if (hasValues && !window.confirm("Replace the rows you have entered with this panel?")) return;
    setTemplate(t.code);
    setTestName(t.name);
    setSpecimen(t.specimen);
    setRows(t.parameters.map((p) => ({ parameter: p.parameter, value: "", unit: p.unit ?? "", reference_range: p.reference_range ?? "" })));
    setErrors({});
  }

  function setRow(i: number, key: keyof TestResultInput, value: string) {
    setRows((all) => all.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
    setErrors((e) => {
      const next = { ...e };
      delete next[`results.${i}.${key}`];
      delete next.results;
      return next;
    });
  }

  function reset() {
    setSaved(null);
    setPatient(null);
    setTemplate("");
    setTestName("");
    setSpecimen("");
    setReportedOn(today);
    setReferredBy("");
    setRows([blankRow()]);
    setFindings("");
    setNotes("");
    setErrors({});
    setAlert(null);
  }

  function validate(file: File | null): FieldErrors {
    const e: FieldErrors = {};
    if (!patient) e.patient = "Choose the patient this report is for.";
    if (!testName.trim()) e.test_name = "Enter the test name, or pick a panel above.";
    if (!reportedOn) e.reported_on = "Choose the test date.";
    const used = usedRows(rows);
    // Keys match the server's (results.N.field, counted over the rows that are sent).
    used.forEach((r, index) => {
      if (!r.parameter.trim()) e[`results.${index}.parameter`] = "Name the parameter.";
      if (!r.value.trim()) e[`results.${index}.value`] = "Enter the value.";
    });
    if (!used.length && !findings.trim() && !file) e.results = "Enter at least one result, type the findings, or attach the report file.";
    if (file && file.size > MAX_FILE_MB * 1024 * 1024) e.file = `The report file must be ${MAX_FILE_MB} MB or smaller.`;
    return e;
  }

  function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (upload.isPending) return;
    setAlert(null);
    const fd = new FormData(ev.currentTarget);
    const file = fd.get("file") instanceof File && (fd.get("file") as File).size > 0 ? (fd.get("file") as File) : null;

    const found = validate(file);
    setErrors(found);
    if (Object.keys(found).length) {
      setAlert("Please fix the highlighted fields.");
      form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
      return;
    }

    const body = new FormData();
    body.append("test_name", testName.trim());
    body.append("reported_on", reportedOn);
    if (specimen.trim()) body.append("specimen", specimen.trim());
    if (referredBy) body.append("referred_by", referredBy);
    const part = String(fd.get("body_part") ?? "");
    if (part) body.append("body_part", part);
    if (findings.trim()) body.append("result_text", findings.trim());
    if (notes.trim()) body.append("notes", notes.trim());
    if (file) body.append("file", file);
    usedRows(rows).forEach((r, i) => {
      body.append(`results[${i}][parameter]`, r.parameter.trim());
      body.append(`results[${i}][value]`, r.value.trim());
      if (r.unit.trim()) body.append(`results[${i}][unit]`, r.unit.trim());
      if (r.reference_range.trim()) body.append(`results[${i}][reference_range]`, r.reference_range.trim());
    });

    upload.mutate(body, {
      onSuccess: (res) => setSaved(res.data.data),
      onError: (err) => {
        const failure = parseFormError(err);
        setErrors(failure.fields);
        setAlert(failure.message ?? "Please fix the highlighted fields.");
      },
    });
  }

  if (saved) {
    const abnormal = saved.results.filter((r) => r.flag === "low" || r.flag === "high").length;
    return (
      <>
        <PageHeader title="Report saved" subtitle="The patient and their doctors can now see it in their records." />
        <Card className="mx-auto max-w-xl text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
          <p className="mt-3 text-lg font-semibold">{saved.test_name}</p>
          <p className="text-sm text-muted-foreground">Report {saved.report_no} · {patient?.name}</p>
          {saved.results.length > 0 && (
            <p className={cn("mt-2 text-sm font-medium", abnormal ? "text-rose-700" : "text-emerald-700")}>
              {abnormal ? `${abnormal} of ${saved.results.length} results outside the reference range` : `${saved.results.length} results, all within range`}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <DownloadPdfButton report={saved} />
            <button type="button" onClick={reset} className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted"><Plus className="h-4 w-4" /> Enter another report</button>
            <Link to="/lab" className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Back to reports</Link>
          </div>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="New test report" subtitle="Find the patient, pick a panel and enter the results. Out-of-range values are flagged automatically." />
      <form ref={form} onSubmit={submit} noValidate className="mx-auto max-w-5xl space-y-6">
        <FormAlert message={alert} />

        {/* 1. Patient */}
        <Card>
          <Step n={1} title="Patient" />
          {patient ? (
            <div className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary-soft/50 p-3">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-card text-primary"><UserRound className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{patient.name}</p>
                <p className="truncate text-xs text-muted-foreground">{patientLine(patient)}</p>
              </div>
              <button type="button" onClick={() => setPatient(null)} className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-muted-foreground hover:bg-card"><X className="h-3.5 w-3.5" /> Change</button>
            </div>
          ) : (
            <PatientFinder error={errors.patient} onPick={(p) => { setPatient(p); setErrors((e) => { const n = { ...e }; delete n.patient; return n; }); }} />
          )}
        </Card>

        {/* 2. Test */}
        <Card>
          <Step n={2} title="Test" />
          <p className="mb-2 text-xs font-medium text-muted-foreground">Start from a panel</p>
          <div className="mb-5 flex flex-wrap gap-2">
            {templates.isLoading ? <Spinner /> : (templates.data ?? []).map((t) => (
              <button key={t.code} type="button" onClick={() => applyTemplate(t)} aria-pressed={template === t.code}
                className={cn("rounded-full border px-3 py-1.5 text-xs font-medium transition", template === t.code ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/40")}>
                {t.name}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Labelled label="Test name" error={errors.test_name}>
              <input value={testName} onChange={(e) => { setTestName(e.target.value); setErrors((x) => ({ ...x, test_name: "" })); }} maxLength={200} placeholder="e.g. Complete Blood Count" aria-invalid={!!errors.test_name} className={fieldCls} />
            </Labelled>
            <Labelled label="Specimen (optional)">
              <input value={specimen} onChange={(e) => setSpecimen(e.target.value)} maxLength={100} placeholder="e.g. Blood (EDTA)" className={fieldCls} />
            </Labelled>
            <Labelled label="Test date" error={errors.reported_on}>
              <DatePicker value={reportedOn} onChange={setReportedOn} max={today} aria-label="Test date" />
            </Labelled>
            <Labelled label="Referred by (optional)" error={errors.referred_by}>
              <select value={referredBy} onChange={(e) => setReferredBy(e.target.value)} className={fieldCls}>
                <option value="">Self / not referred</option>
                {(doctors.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}{d.department ? ` · ${d.department.name}` : ""}</option>)}
              </select>
            </Labelled>
            <Labelled label="Body part (optional)">
              <BodyPartSelect className={fieldCls} />
            </Labelled>
          </div>
        </Card>

        {/* 3. Results */}
        <Card>
          <Step n={3} title="Results" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="pb-2 pr-2">Parameter</th>
                  <th className="w-36 pb-2 pr-2">Result</th>
                  <th className="w-28 pb-2 pr-2">Unit</th>
                  <th className="w-40 pb-2 pr-2">Reference range</th>
                  <th className="w-20 pb-2 pr-2">Flag</th>
                  <th className="w-10 pb-2"><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const index = usedRows(rows).indexOf(r);
                  const pErr = index >= 0 ? errors[`results.${index}.parameter`] : undefined;
                  const vErr = index >= 0 ? errors[`results.${index}.value`] : undefined;
                  return (
                    <tr key={i} className="align-top">
                      <td className="py-1 pr-2">
                        <input value={r.parameter} onChange={(e) => setRow(i, "parameter", e.target.value)} maxLength={150} placeholder="e.g. Haemoglobin" aria-label={`Parameter ${i + 1}`} aria-invalid={!!pErr} className={fieldCls} />
                        {pErr && <p className="mt-1 text-xs text-destructive">{pErr}</p>}
                      </td>
                      <td className="py-1 pr-2">
                        <input value={r.value} onChange={(e) => setRow(i, "value", e.target.value)} maxLength={100} placeholder="Value" aria-label={`Result for ${r.parameter || `row ${i + 1}`}`} aria-invalid={!!vErr} className={cn(fieldCls, "font-semibold tabular-nums")} />
                        {vErr && <p className="mt-1 text-xs text-destructive">{vErr}</p>}
                      </td>
                      <td className="py-1 pr-2"><input value={r.unit} onChange={(e) => setRow(i, "unit", e.target.value)} maxLength={50} placeholder="Unit" aria-label={`Unit ${i + 1}`} className={fieldCls} /></td>
                      <td className="py-1 pr-2"><input value={r.reference_range} onChange={(e) => setRow(i, "reference_range", e.target.value)} maxLength={100} placeholder="e.g. 13 - 17" aria-label={`Reference range ${i + 1}`} className={fieldCls} /></td>
                      <td className="py-1 pr-2 pt-3"><FlagBadge flag={flagOf(r.value, r.reference_range)} /></td>
                      <td className="py-1">
                        <button type="button" onClick={() => setRows((all) => (all.length === 1 ? [blankRow()] : all.filter((_, j) => j !== i)))} aria-label={`Remove row ${i + 1}`} className="grid h-10 w-10 place-items-center rounded-lg text-muted-foreground hover:bg-rose-50 hover:text-rose-700">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={() => setRows((all) => [...all, blankRow()])} className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-primary/50 px-3 text-sm font-semibold text-primary hover:bg-primary-soft">
            <Plus className="h-4 w-4" /> Add row
          </button>
          {errors.results && <p className="mt-3 text-sm text-destructive">{errors.results}</p>}

          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Labelled label="Findings (optional)" hint="For imaging or descriptive tests, e.g. X-ray or ultrasound.">
              <textarea value={findings} onChange={(e) => setFindings(e.target.value)} maxLength={20000} rows={4} className={textareaCls} placeholder="Type the findings / impression…" />
            </Labelled>
            <Labelled label="Comments (optional)" hint="Shown at the end of the report.">
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={4} className={textareaCls} placeholder="e.g. Correlate clinically. Repeat after 4 weeks." />
            </Labelled>
          </div>
          <Labelled label="Attach the original report (optional)" error={errors.file} hint={`PDF, JPG or PNG up to ${MAX_FILE_MB} MB, e.g. a machine printout or an X-ray image.`}>
            <input name="file" type="file" accept="application/pdf,image/jpeg,image/png" className="w-full rounded-lg border border-dashed border-border p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium" />
          </Labelled>
        </Card>

        <div className="flex items-center justify-end gap-3">
          <Link to="/lab" className="inline-flex h-11 items-center rounded-xl px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Cancel</Link>
          <button type="submit" disabled={upload.isPending} className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-primary hover:bg-primary-deep disabled:opacity-60">
            {upload.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : <><FlaskConical className="h-4 w-4" /> Save report</>}
          </button>
        </div>
      </form>
    </>
  );
}

function patientLine(p: LabPatient) {
  return [p.age !== null ? `${p.age} yrs` : null, p.gender, p.phone, p.email].filter(Boolean).join(" · ");
}

/** Search by name, phone or email; identity details only, so the right person is picked. */
function PatientFinder({ onPick, error }: { onPick: (p: LabPatient) => void; error?: string }) {
  const [q, setQ] = useState("");
  const term = useDeferredValue(q.trim());
  const found = useLabPatients(term);
  const list = found.data ?? [];

  return (
    <div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Search by name, phone or email…" aria-label="Find patient" aria-invalid={!!error}
          className={cn(fieldCls, "h-11 pl-9")} />
      </div>
      {error && <p className="mt-1.5 text-sm text-destructive">{error}</p>}
      {term.length >= 2 && (
        <div className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-border">
          {found.isLoading ? <Spinner /> : list.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">No patient matches “{term}”. Ask the patient to register first.</p>
          ) : (
            <ul className="divide-y divide-border">
              {list.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onPick(p)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/60">
                    <UserRound className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{p.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{patientLine(p)}</span>
                    </span>
                    <span className="text-xs font-semibold text-primary">Select</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {term.length > 0 && term.length < 2 && <p className="mt-1.5 text-xs text-muted-foreground">Type at least 2 letters.</p>}
    </div>
  );
}

function Step({ n, title }: { n: number; title: string }) {
  return (
    <h2 className="mb-4 flex items-center gap-2 font-semibold">
      <span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{n}</span> {title}
    </h2>
  );
}

function Labelled({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="mt-1 block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-destructive">{error}</span> : hint ? <span className="mt-1 block text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}
