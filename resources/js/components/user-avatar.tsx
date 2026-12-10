import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const TONES = ["bg-rose-100 text-rose-700", "bg-sky-100 text-sky-700", "bg-emerald-100 text-emerald-700", "bg-amber-100 text-amber-800", "bg-violet-100 text-violet-700", "bg-teal-100 text-teal-700"];

/** Initials from the meaningful part of a name ("Demo Dr. Nusrat Jahan" → "NJ"). */
export function initialsOf(name: string) {
  const words = name.split(/\s+/).filter((w) => w && !/^(demo|dr\.?|patient|pharmacist)$/i.test(w));
  return (words.length ? words : name.split(/\s+/)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}

function toneFor(seed: string) {
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length];
}

const SIZES = { sm: "h-8 w-8 text-xs", md: "h-9 w-9 text-xs", lg: "h-14 w-14 text-lg", xl: "h-20 w-20 text-2xl" } as const;

/** Profile photo with an initials fallback (also used if the image fails to load). */
export function UserAvatar({ name, url, seed, size = "md", className }: { name: string; url?: string | null; seed?: string; size?: keyof typeof SIZES; className?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);

  return url && !failed ? (
    <img src={url} alt="" onError={() => setFailed(true)} className={cn("shrink-0 rounded-full object-cover", SIZES[size], className)} />
  ) : (
    <span aria-hidden="true" className={cn("grid shrink-0 place-items-center rounded-full font-bold", toneFor(seed ?? name), SIZES[size], className)}>
      {initialsOf(name)}
    </span>
  );
}
