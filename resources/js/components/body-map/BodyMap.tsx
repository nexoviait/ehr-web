import { useMemo, useState, type KeyboardEvent } from "react";
import { FileText, FlaskConical, X } from "lucide-react";
import { Card } from "@/components/app-ui";
import { Dialog } from "@/components/dialog";
import { bodyPartLabel } from "@/components/body-part-select";
import { ReportCard } from "@/components/report-card";
import { useBodyParts } from "@/hooks/queries";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BodyPartInfo, MedicalRecord, TestReport } from "@/types/api";
import { RibLines, shapes, Silhouette } from "./shapes";

type Layer = "all" | "bone" | "organ";

const layers: [Layer, string][] = [
  ["all", "সব · All"],
  ["bone", "হাড় · Bones"],
  ["organ", "অঙ্গ · Organs"],
];

/**
 * Interactive skeleton-and-organs figure. Parts with linked clinical records or
 * test reports are highlighted; choosing a part lists them. Works with mouse,
 * touch and keyboard, and repeats everything in a text list for screen readers.
 */
export function BodyMap({ records = [], reports = [], title = "আমার শরীর · My Body", compact = false }: {
  records?: MedicalRecord[];
  reports?: TestReport[];
  title?: string;
  /** Sidebar layout: smaller figure, parts as chips, details open in a side panel. */
  compact?: boolean;
}) {
  const { data: catalogue = [] } = useBodyParts();
  const [layer, setLayer] = useState<Layer>("all");
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const info = useMemo(() => new Map(catalogue.map((p) => [p.key, p])), [catalogue]);
  const byPart = useMemo(() => {
    const map = new Map<string, { records: MedicalRecord[]; reports: TestReport[] }>();
    const entry = (key: string) => map.get(key) ?? map.set(key, { records: [], reports: [] }).get(key)!;
    records.forEach((r) => r.body_part && entry(r.body_part).records.push(r));
    reports.forEach((t) => t.body_part && entry(t.body_part).reports.push(t));
    return map;
  }, [records, reports]);

  const countOf = (key: string) => (byPart.get(key)?.records.length ?? 0) + (byPart.get(key)?.reports.length ?? 0);

  // In the combined view organs cover the spine, pelvis and ribs. Bones that have
  // records are drawn last so their highlight stays visible and clickable.
  const ordered =
    layer === "all"
      ? [
          ...shapes.filter((s) => s.layer === "bone" && countOf(s.key) === 0),
          ...shapes.filter((s) => s.layer === "organ"),
          ...shapes.filter((s) => s.layer === "bone" && countOf(s.key) > 0),
        ]
      : shapes;
  const linkedParts = catalogue.filter((p) => countOf(p.key) > 0);
  const focus = hovered ?? selected;

  function visible(shapeLayer: "bone" | "organ") {
    return layer === "all" || layer === shapeLayer;
  }

  function onKey(e: KeyboardEvent, key: string) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setSelected(key);
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={cn("font-semibold", compact ? "text-base" : "text-lg")}>{title}</h2>
        <div className={cn("flex rounded-xl bg-muted p-1 font-semibold", compact ? "w-full text-xs" : "text-sm")} role="group" aria-label="Layers">
          {layers.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setLayer(key)}
              aria-pressed={layer === key}
              className={cn("rounded-lg py-1.5 transition", compact ? "flex-1 px-2" : "px-3", layer === key ? "bg-card text-primary shadow-soft" : "text-muted-foreground")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={cn(compact ? "mt-3" : "mt-4 grid gap-6 md:grid-cols-[minmax(0,320px)_1fr]")}>
        <div>
          {/* Live label for the part under the pointer / keyboard focus. */}
          <p className="h-6 text-center text-sm font-medium" aria-live="polite">
            {focus ? <PartName part={info.get(focus)} count={countOf(focus)} /> : <span className="text-muted-foreground">একটি অংশে ট্যাপ করুন · Tap a part</span>}
          </p>
          <svg viewBox="0 0 300 620" className={cn("mx-auto mt-2 w-full select-none", compact ? "max-w-[210px]" : "max-w-[320px]")} role="img" aria-label="Body map">
            <Silhouette />
            {ordered.map((s) => {
              const shown = visible(s.layer);
              // In organ view the skeleton stays as faint context.
              if (!shown && !(layer === "organ" && s.layer === "bone")) return null;
              const interactive = shown;
              const count = countOf(s.key);
              const isSelected = selected === s.key;
              const fill = count > 0 ? "var(--primary)" : s.color;
              const label = info.get(s.key);

              return (
                <g
                  key={s.key}
                  data-part={s.key}
                  role={interactive ? "button" : undefined}
                  tabIndex={interactive ? 0 : -1}
                  aria-label={interactive && label ? `${label.bn}, ${label.en}${count ? `, ${count} item${count > 1 ? "s" : ""}` : ""}` : undefined}
                  aria-pressed={interactive ? isSelected : undefined}
                  onMouseEnter={() => interactive && setHovered(s.key)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => interactive && setHovered(s.key)}
                  onBlur={() => setHovered(null)}
                  onClick={() => interactive && setSelected(s.key)}
                  onKeyDown={(e) => interactive && onKey(e, s.key)}
                  className={cn("outline-none", interactive ? "cursor-pointer" : "pointer-events-none opacity-20")}
                >
                  {s.render({
                    fill,
                    fillOpacity: s.layer === "organ" && layer === "all" ? 0.88 : 1,
                    stroke: isSelected || hovered === s.key ? "var(--foreground)" : count > 0 ? "var(--primary-deep)" : "#b9ad94",
                    strokeWidth: isSelected || hovered === s.key ? 2.5 : 1,
                  })}
                </g>
              );
            })}
            {visible("bone") && <RibLines />}
          </svg>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-primary" /> রেকর্ড আছে · Has records</span>
            <span>রোগীর বাম দিক ছবির ডানে · Patient's left is on the right</span>
          </div>
        </div>

        {compact ? (
          <div className="mt-4 border-t border-border pt-4">
            {linkedParts.length ? (
              <>
                <p className="mb-2 text-xs font-medium text-muted-foreground">রিপোর্ট আছে · Has reports</p>
                <div className="flex flex-wrap gap-2">
                  {linkedParts.map((p) => (
                    <button
                      key={p.key}
                      onClick={() => setSelected(p.key)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs font-medium hover:border-primary/50 hover:bg-primary-soft"
                    >
                      {p.bn} · {p.en}
                      <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">{countOf(p.key)}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">এখনো কোনো রিপোর্ট শরীরের অংশের সাথে যুক্ত হয়নি। · No reports linked to a body part yet.</p>
            )}
            <Dialog
              open={!!selected}
              onClose={() => setSelected(null)}
              variant="right"
              title={selected ? `${info.get(selected)?.bn ?? ""} · ${info.get(selected)?.en ?? ""}` : ""}
              description="Reports and records for this part of the body"
            >
              {selected && <PartPanel part={info.get(selected)} items={byPart.get(selected)} onClose={() => setSelected(null)} bare />}
            </Dialog>
          </div>
        ) : (
        <div className="min-w-0">
          {selected ? (
            <PartPanel part={info.get(selected)} items={byPart.get(selected)} onClose={() => setSelected(null)} />
          ) : (
            <div>
              <p className="text-sm text-muted-foreground">
                {linkedParts.length
                  ? "রঙিন অংশে আপনার রিপোর্ট বা রেকর্ড আছে। অংশটি বেছে নিন। · Highlighted parts have reports or records — choose one."
                  : "এখনো কোনো রিপোর্ট শরীরের অংশের সাথে যুক্ত হয়নি। · No reports are linked to a body part yet."}
              </p>
              {linkedParts.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {linkedParts.map((p) => (
                    <li key={p.key}>
                      <button onClick={() => setSelected(p.key)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-border px-4 py-3 text-left text-sm hover:border-primary/40">
                        <span className="font-medium">{bodyPartLabel(p)}</span>
                        <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-bold text-primary">{countOf(p.key)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer text-muted-foreground">সব অংশের নাম · All part names ({catalogue.length})</summary>
                <ul className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                  {catalogue.map((p) => (
                    <li key={p.key}>
                      <button onClick={() => setSelected(p.key)} className="text-left hover:text-primary">{bodyPartLabel(p)}</button>
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          )}
        </div>
        )}
      </div>
    </Card>
  );
}

function PartName({ part, count }: { part?: BodyPartInfo; count: number }) {
  if (!part) return null;
  return (
    <>
      <span>{part.bn}</span> <span className="text-muted-foreground">· {part.en}</span>
      {count > 0 && <span className="ml-2 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-bold text-primary">{count}</span>}
    </>
  );
}

function PartPanel({ part, items, onClose, bare = false }: { part?: BodyPartInfo; items?: { records: MedicalRecord[]; reports: TestReport[] }; onClose: () => void; bare?: boolean }) {
  const records = items?.records ?? [];
  const reports = items?.reports ?? [];

  return (
    <div>
      <div className={cn("flex items-start justify-between gap-3", bare && "hidden")}>
        <div>
          <p className="text-lg font-semibold">{part?.bn}</p>
          <p className="text-sm text-muted-foreground">{part?.en}</p>
        </div>
        <button onClick={onClose} className="rounded-full p-1 text-muted-foreground hover:bg-muted" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
      </div>

      {records.length + reports.length === 0 && (
        <p className="mt-4 rounded-xl bg-muted p-4 text-sm text-muted-foreground">এই অংশের কোনো রিপোর্ট বা রেকর্ড নেই। · Nothing recorded for this part.</p>
      )}

      {reports.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><FlaskConical className="h-4 w-4 text-warning" /> Test reports</p>
          <div className="space-y-3">{reports.map((t) => <ReportCard key={t.id} report={t} />)}</div>
        </div>
      )}

      {records.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><FileText className="h-4 w-4 text-primary" /> Clinical records</p>
          <div className="space-y-3">
            {records.map((r) => (
              <Card key={r.id}>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{r.title}</p>
                  <span className="shrink-0 rounded bg-muted px-2 py-0.5 text-xs">{r.kind}</span>
                </div>
                <p className="text-xs text-muted-foreground">{r.author?.name} · {fmtDate(r.created_at)}</p>
                <p className="mt-2 whitespace-pre-line text-sm">{r.content}</p>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
