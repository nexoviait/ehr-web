const BAR = "#2a78d6"; // single-series blue (validated: contrast ≥ 3:1 on white, inside the lightness band)

/** Horizontal bar list: label, value and share, one neutral hue. */
export function BarList({ items, total }: { items: { label: string; value: number; hint?: string }[]; total?: number }) {
  const sum = total ?? items.reduce((a, b) => a + b.value, 0);
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-foreground">{item.label}</span>
            <span className="tabular-nums">
              <span className="font-semibold">{item.value}</span>
              {sum > 0 && <span className="ml-1.5 text-xs text-muted-foreground">{Math.round((item.value / sum) * 100)}%</span>}
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" title={item.hint}>
            <div className="h-full rounded-full" style={{ width: `${(item.value / max) * 100}%`, background: BAR }} />
          </div>
          {item.hint && <p className="mt-1 text-xs text-muted-foreground">{item.hint}</p>}
        </li>
      ))}
    </ul>
  );
}
