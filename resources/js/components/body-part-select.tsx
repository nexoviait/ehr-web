import { useBodyParts } from "@/hooks/queries";
import type { BodyPartInfo } from "@/types/api";

/** "বাম ফুসফুস · Left lung" */
export function bodyPartLabel(part: BodyPartInfo | undefined) {
  return part ? `${part.bn} · ${part.en}` : "";
}

/** Lookup helper: key → catalogue entry. */
export function useBodyPartMap() {
  const { data = [] } = useBodyParts();
  return new Map(data.map((p) => [p.key, p]));
}

/** Optional body-part picker, grouped into bones and organs, labelled in Bangla and English. */
export function BodyPartSelect({ name = "body_part", className, defaultValue = "" }: { name?: string; className?: string; defaultValue?: string }) {
  const { data = [] } = useBodyParts();
  const groups: [string, BodyPartInfo["group"]][] = [["অঙ্গ · Organs", "organ"], ["হাড় · Bones", "bone"]];

  return (
    <select name={name} defaultValue={defaultValue} className={className} aria-label="Body part">
      <option value="">শরীরের অংশ (ঐচ্ছিক) · Body part (optional)</option>
      {groups.map(([label, group]) => (
        <optgroup key={group} label={label}>
          {data.filter((p) => p.group === group).map((p) => (
            <option key={p.key} value={p.key}>{bodyPartLabel(p)}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
