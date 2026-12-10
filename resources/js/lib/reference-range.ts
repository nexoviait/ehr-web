import type { ResultFlag } from "@/types/api";

/**
 * Live preview of the flag the server will store (App\Support\ReferenceRange holds the rule that
 * counts; keep the two in step). Handles "13 - 17", "3.5 to 5.0", "< 200", "<= 5.6", "> 40", "up to 40".
 */
export function flagOf(value: string, range: string): ResultFlag | null {
  const v = toNumber(value);
  const r = range.trim();
  if (v === null || !r) return null;

  const num = "(-?[\\d,]*\\.?\\d+)";
  let m = new RegExp(`^${num}\\s*(?:-|–|—|to)\\s*${num}$`, "i").exec(r);
  if (m) {
    const [min, max] = [toNumber(m[1])!, toNumber(m[2])!];
    return v < min ? "low" : v > max ? "high" : "normal";
  }
  m = new RegExp(`^(<=?|≤|up\\s*to|below|less\\s+than)\\s*${num}$`, "i").exec(r);
  if (m) {
    const max = toNumber(m[2])!;
    const strict = m[1] === "<" || /^(below|less)/i.test(m[1]);
    return (strict ? v >= max : v > max) ? "high" : "normal";
  }
  m = new RegExp(`^(>=?|≥|above|more\\s+than)\\s*${num}$`, "i").exec(r);
  if (m) {
    const min = toNumber(m[2])!;
    const strict = m[1] === ">" || /^(above|more)/i.test(m[1]);
    return (strict ? v <= min : v < min) ? "low" : "normal";
  }
  return null;
}

function toNumber(text: string): number | null {
  const clean = text.replace(/[,\s]/g, "");
  return clean !== "" && Number.isFinite(Number(clean)) ? Number(clean) : null;
}
